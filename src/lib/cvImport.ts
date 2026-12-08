export type CvImportProgress = {
  stage: 'reading' | 'ocr';
  page: number;
  totalPages: number;
  percent?: number;
};

export type CvProfileSuggestions = {
  name: string;
  email: string;
  phone: string;
  headline: string;
  summary: string;
  skills: string[];
  portfolio: CvPortfolioSuggestion[];
  workExperience: CvWorkExperienceSuggestion[];
};

export type CvPortfolioSuggestion = {
  title: string;
  url: string;
  description: string;
};

export type CvWorkExperienceSuggestion = {
  title: string;
  company: string;
  location: string;
  start_date: string;
  end_date: string;
  is_current: false;
  description: string;
};

type ProgressHandler = (progress: CvImportProgress) => void;

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_PDF_PAGES = 12;
const MIN_PAGE_TEXT_LENGTH = 35;

const createOcrWorker = async (
  onProgress: ProgressHandler | undefined,
  getActivePage: () => number,
  totalPages: number
) => {
  const { createWorker } = await import('tesseract.js');
  return createWorker('eng', 1, {
    logger: message => {
      if (message.status === 'recognizing text') {
        onProgress?.({
          stage: 'ocr',
          page: getActivePage(),
          totalPages,
          percent: Math.round(message.progress * 100)
        });
      }
    }
  });
};

const extractPdfText = async (file: File, onProgress?: ProgressHandler) => {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default;
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let ocrWorker: Awaited<ReturnType<typeof createOcrWorker>> | undefined;
  let activeOcrPage = 0;
  const pageTexts: string[] = [];

  try {
    const pdf = await loadingTask.promise;
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(`For CV import, use a PDF with ${MAX_PDF_PAGES} pages or fewer.`);
    }

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      onProgress?.({ stage: 'reading', page: pageNumber, totalPages: pdf.numPages });
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      let pageText = content.items.map(item => {
        if (!('str' in item) || typeof item.str !== 'string') return '';
        return `${item.str}${'hasEOL' in item && item.hasEOL ? '\n' : ' '}`;
      }).join('').trim();

      if (pageText.replace(/\s/g, '').length < MIN_PAGE_TEXT_LENGTH) {
        activeOcrPage = pageNumber;
        ocrWorker ??= await createOcrWorker(onProgress, () => activeOcrPage, pdf.numPages);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        try {
          await page.render({ canvas, viewport }).promise;
          const result = await ocrWorker.recognize(canvas);
          if (result.data.text.trim()) pageText = result.data.text.trim();
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
      pageTexts.push(pageText);
    }

    return pageTexts.join('\n');
  } finally {
    try {
      await ocrWorker?.terminate();
    } finally {
      await loadingTask.destroy();
    }
  }
};

export async function extractCvText(file: File, onProgress?: ProgressHandler): Promise<string> {
  if (!file.size || file.size > MAX_FILE_SIZE) {
    throw new Error('Choose a CV file that is 10 MB or smaller.');
  }

  const extension = file.name.split('.').pop()?.toLowerCase();
  let text = '';
  if (extension === 'pdf' || file.type === 'application/pdf') {
    text = await extractPdfText(file, onProgress);
  } else if (extension === 'docx' || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    onProgress?.({ stage: 'reading', page: 1, totalPages: 1 });
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    text = result.value;
  } else {
    throw new Error('CV import supports PDF and DOCX files. You can still upload DOC files with a job application.');
  }

  const normalizedText = text.replace(/\u0000/g, '').trim();
  if (!normalizedText) {
    throw new Error('No readable text was found. Try a clearer PDF or enter your profile details manually.');
  }
  return normalizedText;
}

const SECTION_ALIASES = {
  summary: ['summary', 'professional summary', 'profile', 'professional profile', 'career summary', 'objective', 'about me'],
  skills: ['skills', 'technical skills', 'key skills', 'core competencies', 'competencies', 'areas of expertise', 'skills expertise'],
  projects: ['projects', 'selected projects', 'personal projects', 'key projects', 'professional projects', 'project experience', 'portfolio'],
  other: [
    'experience', 'work experience', 'work history', 'professional experience', 'employment history',
    'research experience', 'education', 'certifications', 'languages', 'references', 'contacts',
    'background information', 'date of birth', 'gender', 'religion', 'hobbies', 'other skills'
  ]
};
const WORK_EXPERIENCE_SECTION_ALIASES = [
  'research experience', 'work experience', 'work history', 'professional experience', 'employment history', 'experience'
];

const normalizeHeading = (line: string) => line
  .toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const getHeading = (line: string) => {
  const colonIndex = line.indexOf(':');
  const candidate = colonIndex >= 0 ? line.slice(0, colonIndex) : line;
  const normalized = normalizeHeading(candidate);
  const allAliases = [...SECTION_ALIASES.summary, ...SECTION_ALIASES.skills, ...SECTION_ALIASES.projects, ...SECTION_ALIASES.other];
  return allAliases.find(alias => normalizeHeading(alias) === normalized);
};

const extractSectionLines = (lines: string[], aliases: string[]) => {
  for (let index = 0; index < lines.length; index += 1) {
    const heading = getHeading(lines[index]);
    if (!heading || !aliases.includes(heading)) continue;
    const colonIndex = lines[index].indexOf(':');
    const inlineContent = colonIndex >= 0 ? lines[index].slice(colonIndex + 1).trim() : '';
    const sectionLines = inlineContent ? [inlineContent] : [];
    for (let nextIndex = index + 1; nextIndex < lines.length && !getHeading(lines[nextIndex]); nextIndex += 1) {
      sectionLines.push(lines[nextIndex]);
    }
    return sectionLines;
  }
  return [];
};

const extractSection = (lines: string[], aliases: string[]) => extractSectionLines(lines, aliases).join('\n').trim();

const extractPortfolioSuggestions = (sectionLines: string[]): CvPortfolioSuggestion[] => {
  const suggestions: CvPortfolioSuggestion[] = [];
  let current: CvPortfolioSuggestion | null = null;
  const finishCurrent = () => {
    if (current?.title) {
      current.description = current.description.trim().slice(0, 1200);
      suggestions.push(current);
    }
    current = null;
  };

  for (const rawLine of sectionLines) {
    const isBulleted = /^\s*(?:[-*•▪◦]|\d+[.)])\s*/.test(rawLine);
    const line = rawLine.replace(/^\s*(?:[-*•▪◦]|\d+[.)])\s*/, '').trim();
    if (!line) continue;

    const url = line.match(/https?:\/\/[^\s)]+/i)?.[0]?.replace(/[.,;]+$/, '') || '';
    const text = line.replace(/https?:\/\/[^\s)]+/ig, '').replace(/\s+/g, ' ').trim().replace(/[|,;]+$/, '');
    if (!text) {
      if (current && url && !current.url) current.url = url;
      continue;
    }

    const inlineProject = text.match(/^(.{2,100}?)\s*(?::|[—–])\s+(.{12,})$/);
    const isShortTitle = text.length <= 100
      && text.split(/\s+/).length <= 12
      && !/[.!?]$/.test(text);

    if (inlineProject || (isShortTitle && (!isBulleted || !current))) {
      finishCurrent();
      current = {
        title: (inlineProject ? inlineProject[1] : text).replace(/^project\s*[:#-]?\s*/i, '').trim(),
        url,
        description: inlineProject ? inlineProject[2].trim() : ''
      };
      continue;
    }

    if (!current) {
      current = { title: text.slice(0, 100), url, description: '' };
      continue;
    }
    if (url && !current.url) current.url = url;
    current.description = [current.description, text].filter(Boolean).join(' ').slice(0, 1200);
  }

  finishCurrent();
  return suggestions
    .filter(project => project.title.length > 1)
    .slice(0, 8);
};

const extractLabeledProjectSuggestions = (lines: string[]): CvPortfolioSuggestion[] => {
  const suggestions: CvPortfolioSuggestion[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^\s*(capstone|final[- ]year|academic|course|personal)?\s*project\s*:\s*(.*)$/i);
    if (!match) continue;

    const descriptionLines = [match[2].trim()];
    for (let nextIndex = index + 1; nextIndex < lines.length; nextIndex += 1) {
      const line = lines[nextIndex];
      const isUppercaseHeading = line.length <= 80
        && /^[A-Z0-9 &/()-]+$/.test(line)
        && /[A-Z]{2}/.test(line);
      if (getHeading(line) || isUppercaseHeading) break;
      descriptionLines.push(line);
    }

    const description = descriptionLines.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    const url = description.match(/https?:\/\/[^\s)]+/i)?.[0]?.replace(/[.,;]+$/, '') || '';
    suggestions.push({
      title: `${match[1] ? `${match[1].replace(/[- ]/g, ' ')} ` : ''}Project`.trim(),
      url,
      description: description.replace(/https?:\/\/[^\s)]+/ig, '').trim().slice(0, 1200)
    });
  }
  return suggestions;
};

const extractExternalPortfolioSuggestion = (lines: string[]): CvPortfolioSuggestion | null => {
  const urlPattern = /(?:https?:\/\/|www\.)?[a-z0-9](?:[a-z0-9-]*\.)+[a-z]{2,}(?:\/[^\s<>"']*)?/i;
  for (let index = 0; index < lines.length; index += 1) {
    const rawUrl = lines[index].match(urlPattern)?.[0]?.replace(/[.,;:!?)}\]]+$/, '');
    if (!rawUrl) continue;

    const urlIndex = lines[index].indexOf(rawUrl);
    if (urlIndex > 0 && lines[index][urlIndex - 1] === '@') continue;

    const context = lines.slice(Math.max(0, index - 1), index + 2).join(' ');
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    try {
      const parsedUrl = new URL(url);
      const isPortfolioLink = /portfolio/i.test(parsedUrl.hostname)
        || /\/portfolio(?:\/|$)/i.test(parsedUrl.pathname)
        || /\b(?:portfolio|personal website)\b/i.test(context);
      if (!isPortfolioLink) continue;
      return {
        title: 'Online Portfolio',
        url: parsedUrl.toString(),
        description: ''
      };
    } catch {
      continue;
    }
  }
  return null;
};

const parseMonthRange = (line: string) => {
  const monthPattern = 'january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sep|october|oct|november|nov|december|dec';
  const match = line.match(new RegExp(`\\b(${monthPattern})\\s*(?:[-–—]|to)\\s*(${monthPattern})?\\s*(\\d{4})\\b`, 'i'));
  if (!match) return null;

  const monthNumber = (month: string) => {
    const abbreviation = month.slice(0, 3).toLowerCase();
    return ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(abbreviation) + 1;
  };
  const year = match[3];
  const startMonth = monthNumber(match[1]);
  const endMonth = monthNumber(match[2] || match[1]);
  if (!startMonth || !endMonth) return null;

  return {
    start_date: `${year}-${String(startMonth).padStart(2, '0')}`,
    end_date: `${year}-${String(endMonth).padStart(2, '0')}`,
    textStart: match.index ?? 0
  };
};

const extractWorkExperienceSuggestions = (lines: string[]): CvWorkExperienceSuggestion[] => {
  const sectionLines = extractSectionLines(lines, WORK_EXPERIENCE_SECTION_ALIASES);
  const isRoleHeader = (line: string) => (
    line.length <= 160
    && !/[.!?]$/.test(line)
    && !/^work experience description:?$/i.test(line)
    && /\b(assistant|developer|engineer|analyst|annotator|designer|consultant|manager|intern|administrator|specialist|tester|scientist|coordinator)\b/i.test(line)
  );
  const roleIndexes = sectionLines
    .map((line, index) => isRoleHeader(line) ? index : -1)
    .filter(index => index >= 0);
  const suggestions: CvWorkExperienceSuggestion[] = [];

  roleIndexes.forEach((roleIndex, roleNumber) => {
    const roleLine = sectionLines[roleIndex];
    const nextRoleIndex = roleIndexes[roleNumber + 1] ?? sectionLines.length;
    const title = roleLine.split('|')[0].trim();
    let dateRange = parseMonthRange(roleLine);
    let company = '';
    let descriptionStart = roleIndex + 1;

    if (dateRange) {
      const companyLine = sectionLines[roleIndex + 1];
      if (companyLine && !isRoleHeader(companyLine)) {
        company = companyLine.trim();
        descriptionStart = roleIndex + 2;
      }
    } else {
      for (let index = roleIndex + 1; index < Math.min(nextRoleIndex, roleIndex + 4); index += 1) {
        const candidateRange = parseMonthRange(sectionLines[index]);
        if (!candidateRange) continue;
        dateRange = candidateRange;
        company = sectionLines[index].slice(0, candidateRange.textStart).replace(/[|,;\s]+$/, '').trim();
        descriptionStart = index + 1;
        break;
      }
    }

    if (!dateRange || !title || !company) return;

    const description = sectionLines
      .slice(descriptionStart, nextRoleIndex)
      .filter(line => !/^key responsibilities\s*&\s*achievements:?$/i.test(line))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 3000);
    suggestions.push({
      title: title.slice(0, 120),
      company: company.slice(0, 120),
      location: '',
      start_date: dateRange.start_date,
      end_date: dateRange.end_date,
      is_current: false,
      description
    });
  });

  return suggestions.slice(0, 20);
};

export function parseCvText(text: string): CvProfileSuggestions {
  const lines = text
    .replace(/\r/g, '\n')
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
  const phone = lines
    .map(line => line.match(/(?:\+?\d[\d\s().-]{7,}\d)/)?.[0]?.trim() || '')
    .find(candidate => {
      const digitCount = candidate.replace(/\D/g, '').length;
      return digitCount >= 9 && digitCount <= 15;
    }) || '';

  const name = lines.find(line => (
    line.length <= 70
    && line.split(/\s+/).length >= 2
    && line.split(/\s+/).length <= 5
    && line.split(/\s+/).every(word => word.length > 1)
    && !/[:@/\\]/.test(line)
    && !/@|https?:\/\//i.test(line)
    && !/\d/.test(line)
    && !/^(resume|curriculum vitae|cv)$/i.test(line)
    && !getHeading(line)
  )) || '';

  const isHeadlineCandidate = (line: string) => (
    line !== name
    && line.length <= 120
    && line.split(/\s+/).length >= 2
    && line.split(/\s+/).length <= 10
    && line.split(/\s+/).every(word => word.length > 1)
    && !/[:@/\\]/.test(line)
    && !/@|https?:\/\//i.test(line)
    && !/(?:\+?\d[\d\s().-]{7,}\d)/.test(line)
    && !/\d{4,}/.test(line)
    && !/^(resume|curriculum vitae|cv)$/i.test(line)
    && !getHeading(line)
  );
  const summaryHeadingIndex = lines.findIndex(line => SECTION_ALIASES.summary.includes(getHeading(line) || ''));
  const headlineBeforeSummary = summaryHeadingIndex > 0
    ? lines.slice(Math.max(0, summaryHeadingIndex - 5), summaryHeadingIndex).reverse().find(isHeadlineCandidate) || ''
    : '';
  const nameIndex = lines.findIndex(line => line === name);
  const headlineAfterName = nameIndex >= 0
    ? lines.slice(nameIndex + 1, nameIndex + 7).find(isHeadlineCandidate) || ''
    : '';
  const headline = headlineBeforeSummary
    || headlineAfterName
    || lines.slice(0, 6).find(isHeadlineCandidate)
    || '';

  const summaryLines = extractSectionLines(lines, SECTION_ALIASES.summary);
  const repeatedNameIndex = summaryLines.findIndex(line => normalizeHeading(line) === normalizeHeading(name));
  const summary = summaryLines
    .slice(0, repeatedNameIndex >= 0 ? repeatedNameIndex : undefined)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
  const skillsText = extractSection(lines, SECTION_ALIASES.skills)
    .replace(/^[^:\n]{1,60}:\s*/gm, '');
  const skillParts = skillsText
      .split(/[,\n\u2022;|]/)
      .map(skill => skill.replace(/^[\s*-]+|[\s*-]+$/g, '').trim())
      .filter(skill => skill.length > 1 && skill.length <= 60);
  const normalizedSkillParts: string[] = [];
  skillParts.forEach(skill => {
    if (/^\([^()]+\)$/.test(skill) && normalizedSkillParts.length > 0) {
      normalizedSkillParts[normalizedSkillParts.length - 1] += ` ${skill}`;
    } else {
      normalizedSkillParts.push(skill);
    }
  });
  const skills = [...new Set(normalizedSkillParts)].slice(0, 40);
  const externalPortfolio = extractExternalPortfolioSuggestion(lines);
  const portfolioCandidates = [
    ...extractPortfolioSuggestions(extractSectionLines(lines, SECTION_ALIASES.projects)),
    ...extractLabeledProjectSuggestions(lines),
    ...(externalPortfolio ? [externalPortfolio] : [])
  ];
  const seenProjectTitles = new Set<string>();
  const seenPortfolioUrls = new Set<string>();
  const portfolio = portfolioCandidates.filter(project => {
    const normalizedTitle = project.title.toLowerCase();
    const normalizedUrl = project.url.trim().toLowerCase().replace(/\/+$/, '');
    if (seenProjectTitles.has(normalizedTitle) || (normalizedUrl && seenPortfolioUrls.has(normalizedUrl))) return false;
    seenProjectTitles.add(normalizedTitle);
    if (normalizedUrl) seenPortfolioUrls.add(normalizedUrl);
    return true;
  }).slice(0, 8);
  const workExperience = extractWorkExperienceSuggestions(lines);

  return { name, email, phone, headline, summary, skills, portfolio, workExperience };
}
