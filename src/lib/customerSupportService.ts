import { supabase } from './supabase';

export type SupportCustomerRole = 'client' | 'freelancer';
export type SupportMessageRole = 'customer' | 'admin';
export type SupportConversationStatus = 'open' | 'pending' | 'resolved';

export interface SupportConversation {
  id: string;
  customer_id: string;
  customer_role: SupportCustomerRole;
  customer_name: string;
  customer_email: string;
  assigned_admin_id: string | null;
  status: SupportConversationStatus;
  last_message_preview: string;
  last_message_role: SupportMessageRole | null;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface SupportMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_role: SupportMessageRole;
  body: string;
  attachments: SupportMessageAttachment[];
  created_at: string;
}

export interface SupportMessageAttachment {
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  url: string | null;
  error: string | null;
}

type SupportMessageAttachmentMetadata = Omit<SupportMessageAttachment, 'url' | 'error'>;

export interface SupportAdmin {
  id: string;
  name: string;
  admin_access_level: string;
}

const SUPPORT_MEDIA_BUCKET = 'customer-support-media';
const SUPPORT_ATTACHMENT_MAX_FILES = 5;
const SUPPORT_ATTACHMENT_MAX_IMAGE_OR_DOCUMENT_BYTES = 10 * 1024 * 1024;
const SUPPORT_ATTACHMENT_MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const SUPPORT_ATTACHMENT_URL_TTL_SECONDS = 60 * 60;
const SUPPORT_ATTACHMENT_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/plain': 'txt',
  'text/csv': 'csv'
};

const requireSupabase = () => {
  if (!supabase) throw new Error('Support chat is unavailable because Supabase is not configured.');
  return supabase;
};

export function getSupportAttachmentError(files: Pick<File, 'name' | 'type' | 'size'>[]) {
  if (files.length > SUPPORT_ATTACHMENT_MAX_FILES) {
    return 'Attach no more than five files to one message.';
  }

  let totalSize = 0;
  for (const file of files) {
    if (!SUPPORT_ATTACHMENT_EXTENSIONS[file.type]) {
      return 'Choose an image, MP4/WEBM video, PDF, Word, Excel, PowerPoint, TXT, or CSV file.';
    }
    if (file.size < 1) return `${file.name || 'This file'} is empty.`;

    const isVideo = file.type.startsWith('video/');
    const maxSize = isVideo
      ? SUPPORT_ATTACHMENT_MAX_VIDEO_BYTES
      : SUPPORT_ATTACHMENT_MAX_IMAGE_OR_DOCUMENT_BYTES;
    if (file.size > maxSize) {
      return isVideo
        ? 'Videos must be 50 MB or smaller.'
        : 'Images and documents must be 10 MB or smaller.';
    }
    totalSize += file.size;
  }

  if (totalSize > SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES) {
    return 'Attachments must total 50 MB or less per message.';
  }
  return null;
}

async function signSupportMessageAttachments(messages: SupportMessage[]) {
  const paths = [...new Set(messages.flatMap(message => message.attachments.map(file => file.storage_path)))];
  if (paths.length === 0) return messages;

  const { data, error } = await requireSupabase()
    .storage
    .from(SUPPORT_MEDIA_BUCKET)
    .createSignedUrls(paths, SUPPORT_ATTACHMENT_URL_TTL_SECONDS);

  const signedByPath = new Map((data || []).map(result => [
    result.path,
    { url: result.signedUrl, error: result.error }
  ]));

  return messages.map(message => ({
    ...message,
    attachments: message.attachments.map(file => {
      if (error) return { ...file, url: null, error: error.message };
      const signed = signedByPath.get(file.storage_path);
      if (!signed?.url) {
        return {
          ...file,
          url: null,
          error: signed?.error || 'This attachment is currently unavailable.'
        };
      }
      return { ...file, url: signed.url, error: null };
    })
  }));
}

export async function startSupportConversation(customerRole: SupportCustomerRole) {
  const client = requireSupabase();
  const { data: conversationId, error: startError } = await client.rpc('start_support_conversation', {
    p_customer_role: customerRole
  });
  if (startError) throw startError;
  if (typeof conversationId !== 'string' || !conversationId) {
    throw new Error('Unable to start a support conversation.');
  }

  const { data, error } = await client
    .from('support_conversations')
    .select('id, customer_id, customer_role, customer_name, customer_email, assigned_admin_id, status, last_message_preview, last_message_role, last_message_at, created_at, updated_at')
    .eq('id', conversationId)
    .single();
  if (error) throw error;
  return data as SupportConversation;
}

export async function getMyActiveSupportConversation(customerRole: SupportCustomerRole) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('support_conversations')
    .select('id, customer_id, customer_role, customer_name, customer_email, assigned_admin_id, status, last_message_preview, last_message_role, last_message_at, created_at, updated_at')
    .eq('customer_role', customerRole)
    .neq('status', 'resolved')
    .order('last_message_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as SupportConversation | null;
}

export async function getSupportMessages(conversationId: string) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('support_messages')
    .select('id, conversation_id, sender_id, sender_role, body, attachments, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return signSupportMessageAttachments((data || []) as SupportMessage[]);
}

export async function sendSupportMessage(
  conversationId: string,
  senderRole: SupportMessageRole,
  body: string,
  files: File[] = []
) {
  const trimmedBody = body.trim();
  if (trimmedBody.length > 5000) {
    throw new Error('Messages cannot exceed 5,000 characters.');
  }
  if (!trimmedBody && files.length === 0) throw new Error('Write a message or attach a file.');
  const attachmentError = getSupportAttachmentError(files);
  if (attachmentError) throw new Error(attachmentError);

  const client = requireSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error('Sign in before sending a support message.');

  const attachmentMetadata: SupportMessageAttachmentMetadata[] = [];
  const uploadedPaths: string[] = [];
  let savedMessages: unknown;
  try {
    for (const file of files) {
      const extension = SUPPORT_ATTACHMENT_EXTENSIONS[file.type];
      const storagePath = `${conversationId}/${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await client.storage
        .from(SUPPORT_MEDIA_BUCKET)
        .upload(storagePath, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;

      uploadedPaths.push(storagePath);
      attachmentMetadata.push({
        storage_path: storagePath,
        file_name: file.name
          .replace(/[\\/\u0000-\u001f]/g, '_')
          .trim()
          .slice(0, 255) || `attachment.${extension}`,
        mime_type: file.type,
        file_size: file.size
      });
    }

    const { data, error } = await client.rpc('send_support_message', {
      p_conversation_id: conversationId,
      p_sender_role: senderRole,
      p_body: trimmedBody,
      p_attachments: attachmentMetadata
    });
    if (error) throw error;
    savedMessages = data;
  } catch (error) {
    if (uploadedPaths.length > 0) {
      const { error: cleanupError } = await client.storage.from(SUPPORT_MEDIA_BUCKET).remove(uploadedPaths);
      if (cleanupError) {
        const sendError = error instanceof Error ? error.message : String(error);
        throw new Error(`Could not send the support message: ${sendError} Uploaded files could not be removed: ${cleanupError.message}`);
      }
    }
    throw error;
  }

  if (!Array.isArray(savedMessages) || savedMessages.length !== 1) {
    throw new Error('The support message was saved, but its response could not be loaded.');
  }
  return (await signSupportMessageAttachments([savedMessages[0] as SupportMessage]))[0];
}

export async function getSupportInbox() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('support_conversations')
    .select('id, customer_id, customer_role, customer_name, customer_email, assigned_admin_id, status, last_message_preview, last_message_role, last_message_at, created_at, updated_at')
    .order('last_message_at', { ascending: false });
  if (error) throw error;
  return (data || []) as SupportConversation[];
}

export async function getSupportAdmins() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('list_support_admins');
  if (error) throw error;
  return (data || []) as SupportAdmin[];
}

export async function assignSupportConversation(conversationId: string, adminId: string | null) {
  const client = requireSupabase();
  const { error } = await client.rpc('assign_support_conversation', {
    p_conversation_id: conversationId,
    p_admin_id: adminId
  });
  if (error) throw error;
}

export async function setSupportConversationStatus(
  conversationId: string,
  status: SupportConversationStatus
) {
  const client = requireSupabase();
  const { error } = await client.rpc('set_support_conversation_status', {
    p_conversation_id: conversationId,
    p_status: status
  });
  if (error) throw error;
}

export function subscribeToSupportConversation(
  conversationId: string,
  onMessage: (message: SupportMessage) => void,
  onConversationUpdate: (conversation: SupportConversation) => void,
  onError: (error: Error) => void
) {
  const client = requireSupabase();
  const channel = client
    .channel(`support-conversation-${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'support_messages',
        filter: `conversation_id=eq.${conversationId}`
      },
      payload => {
        void signSupportMessageAttachments([payload.new as SupportMessage])
          .then(([message]) => onMessage(message))
          .catch(error => onError(error instanceof Error ? error : new Error('Unable to load support message attachments.')));
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'support_conversations',
        filter: `id=eq.${conversationId}`
      },
      payload => onConversationUpdate(payload.new as SupportConversation)
    )
    .subscribe(status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onError(new Error('Live support updates are unavailable. Reload the conversation to check for new replies.'));
      }
    });
  return () => {
    void client.removeChannel(channel);
  };
}

export function subscribeToSupportInbox(onChange: () => void, onError: (error: Error) => void) {
  const client = requireSupabase();
  const channel = client
    .channel('support-inbox')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'support_conversations' }, onChange)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, onChange)
    .subscribe(status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onError(new Error('Live inbox updates are unavailable. Refresh to check for new conversations.'));
      }
    });
  return () => {
    void client.removeChannel(channel);
  };
}
