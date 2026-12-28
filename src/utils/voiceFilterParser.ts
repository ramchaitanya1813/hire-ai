import {formatSalaryRange} from '../data/catalog';
import {filterJobsByCriteria} from './regionMatch';
import type {
  Company,
  Department,
  JobListing,
  Seniority,
  VoiceFilterCriteria,
  WorkMode,
} from '../types';

const COMPANY_PATTERNS: Array<[RegExp, string]> = [
  [/\btata\s+consultancy(?:\s+services)?\b|\btcs\b/, 'Tata Consultancy Services'],
  [/\binfosys\b|\binfy\b/, 'Infosys'],
  [/\bhcl\s*tech\b|\bhcl\s+technologies\b|\bhcl\b/, 'HCLTech'],
  [/\bwipro\b/, 'Wipro'],
  [/\btech\s*mahindra\b|\btechm\b/, 'Tech Mahindra'],
  [/\blti\s*mindtree\b|\bmindtree\b|\bltim\b|\bltm\b|\bl&t\s+infotech\b/, 'LTIMindtree'],
  [/\boracle(?:\s+india)?\b|\boci\b/, 'Oracle India'],
  [/\bphone\s*pe\b/, 'PhonePe'],
  [/\bcognizant(?:\s+india)?\b|\bctsh\b/, 'Cognizant India'],
  [/\baccenture(?:\s+india)?\b/, 'Accenture India'],
  [/\bzoho(?:\s+corporation)?\b/, 'Zoho Corporation'],
  [/\brazor\s*pay\b/, 'Razorpay'],
];

const REGION_PATTERNS: Array<[RegExp, string]> = [
  [/\bnavi\s+mumbai\b/, 'Mumbai'],
  [/\bmumbai\b|\bbombay\b|\bthane\b/, 'Mumbai'],
  [/\bhyderabad\b|\bsecunderabad\b|\bhyd\b/, 'Hyderabad'],
  [/\bbengaluru\b|\bbangalore\b|\bblr\b/, 'Bengaluru'],
  [/\bdelhi\s*ncr\b/, 'Delhi NCR'],
  [/\bgurugram\b|\bgurgaon\b/, 'Gurugram'],
  [/\bnoida\b/, 'Noida'],
  [/\bnew\s+delhi\b|\bdelhi\b/, 'Delhi'],
  [/\bpune\b/, 'Pune'],
  [/\bchennai\b|\bmadras\b/, 'Chennai'],
  [/\bkolkata\b|\bcalcutta\b/, 'Kolkata'],
  [/\bahmedabad\b|\bgandhinagar\b/, 'Ahmedabad'],
  [/\bjaipur\b/, 'Jaipur'],
  [/\bkochi\b|\bcochin\b|\bernakulam\b/, 'Kochi'],
  [/\bchandigarh\b/, 'Chandigarh'],
  [/\bindore\b/, 'Indore'],
  [/\bcoimbatore\b/, 'Coimbatore'],
  [/\blucknow\b/, 'Lucknow'],
  [/\bsouth\s+india\b/, 'South India'],
  [/\bnorth\s+india\b/, 'North India'],
  [/\bwest\s+india\b/, 'West India'],
  [/\beast\s+india\b/, 'East India'],
  [/\bncr\b/, 'NCR'],
  [/\bmaharashtra\b/, 'Maharashtra'],
  [/\btelangana\b/, 'Telangana'],
  [/\bkarnataka\b/, 'Karnataka'],
  [/\btamil\s+nadu\b/, 'Tamil Nadu'],
  [/\bgujarat\b/, 'Gujarat'],
  [/\bkerala\b/, 'Kerala'],
  [/\brajasthan\b/, 'Rajasthan'],
  [/\bwest\s+bengal\b/, 'West Bengal'],
  [/\bharyana\b/, 'Haryana'],
  [/\buttar\s+pradesh\b/, 'Uttar Pradesh'],
  [/\bindia\b/, 'India'],
];

const SPECIFIC_KEYWORDS: Array<[RegExp, string]> = [
  [/\bspring\s*boot\b/, 'spring boot'],
  [/\bmicroservices\b/, 'microservices'],
  [/\bjava\b/, 'java'],
  [/\bjavascript\b/, 'javascript'],
  [/\btypescript\b/, 'typescript'],
  [/\breact\b/, 'react'],
  [/\bnode(?:\.?js)?\b/, 'node'],
  [/\bpython\b/, 'python'],
  [/\b(?:full-?stack)\b/, 'full-stack'],
  [/\bfrontend\b|\bfront-end\b/, 'frontend'],
  [/\bbackend\b|\bback-end\b/, 'backend'],
  [/\bdevops\b/, 'devops'],
  [/\bterraform\b/, 'terraform'],
  [/\bkubernetes\b|\bk8s\b/, 'kubernetes'],
  [/\baws\b/, 'aws'],
  [/\bazure\b/, 'azure'],
  [/\bdocker\b/, 'docker'],
  [/\bsre\b/, 'sre'],
  [/\bsnowflake\b/, 'snowflake'],
  [/\bdatabricks\b/, 'databricks'],
  [/\bpyspark\b/, 'pyspark'],
  [/\bspark\b/, 'spark'],
  [/\bkafka\b/, 'kafka'],
  [/\bpostgresql\b|\bpostgres\b/, 'postgresql'],
  [/\bsql\b/, 'sql'],
  [/\b5g\b/, '5g'],
  [/\btelecom\b/, 'telecom'],
  [/\bupi\b/, 'upi'],
  [/\bpayment(?:s|\s+gateway)?\b/, 'payments'],
  [/\bfintech\b/, 'fintech'],
  [/\bhealthcare\b/, 'healthcare'],
  [/\bgenerative\s+ai\b|\bgenai\b|\bgen\s+ai\b/, 'generative ai'],
  [/\brag\b/, 'rag'],
  [/\bcloud\b/, 'cloud'],
  [/\bdesign\s+systems?\b/, 'design systems'],
  [/\bfigma\b/, 'figma'],
  [/\bgo(?:lang)?\b/, 'go'],
  [/\bprogram\s+management\b/, 'program management'],
  [/\bdelivery\b/, 'delivery'],
];

export interface ParsedVoiceResult {
  filters: VoiceFilterCriteria;
  hasStrongSignal: boolean;
  mentionedCompanies: string[];
}

export type VoiceQuestionIntent =
  | 'compare'
  | 'highest_salary'
  | 'salary_lookup'
  | 'entry_level'
  | 'company_info'
  | 'skills_advice'
  | 'equity_benefits'
  | 'city_overview'
  | 'count_summary'
  | 'app_help'
  | 'filtered_search'
  | 'open_question';

export interface VoiceQuestionAnalysis {
  intent: VoiceQuestionIntent;
  filters: VoiceFilterCriteria;
  spokenReply: string;
  relevantJobIds: string[];
  needsAi: boolean;
}

export function extractMentionedCompanies(transcript: string): string[] {
  const lower = transcript.toLowerCase();
  const found: string[] = [];
  for (const [regex, canonical] of COMPANY_PATTERNS) {
    if (regex.test(lower) && !found.includes(canonical)) {
      found.push(canonical);
    }
  }
  return found;
}

export function parseVoiceQueryInstant(transcript: string): ParsedVoiceResult {
  const lower = transcript.trim().toLowerCase();

  let workMode: 'All' | WorkMode = 'All';
  if (/\b(remote|work from home|wfh|anywhere)\b/.test(lower)) workMode = 'Remote';
  else if (/\bhybrid\b/.test(lower)) workMode = 'Hybrid';
  else if (/\b(on-?site|in-?person|in office|office only)\b/.test(lower)) workMode = 'On-site';

  let seniority: 'All' | Seniority = 'All';
  if (/\bstaff\b/.test(lower)) seniority = 'Staff';
  else if (/\b(lead|principal|head of|director)\b/.test(lower)) seniority = 'Lead';
  else if (/\b(senior|sr\.?)\b/.test(lower)) seniority = 'Senior';
  else if (/\b(mid-?level|mid|intermediate)\b/.test(lower)) seniority = 'Mid-level';

  let department: 'All' | Department = 'All';
  if (
    /\b(ai|artificial intelligence|ml|machine learning|data|analytics|genai|gen ai|generative ai|rag|snowflake|databricks|pyspark|llm)\b/.test(
      lower,
    )
  ) {
    department = 'AI & Data';
  } else if (/\b(design|designer|ux|ui|product design|design system)\b/.test(lower)) {
    department = 'Design';
  } else if (
    /\b(product manager|product management|product lead|\bpm\b|\bproduct\b)\b/.test(lower) &&
    !/\bproduct design/.test(lower)
  ) {
    department = 'Product';
  } else if (
    /\b(operations|ops|delivery|program manager|program management|talent|people|recruiting|partnerships)\b/.test(
      lower,
    )
  ) {
    department = 'Operations';
  } else if (
    /\b(engineer|engineering|developer|frontend|backend|full-?stack|software|swe|java|react|node|devops|cloud|5g|telecom|microservices|spring)\b/.test(
      lower,
    )
  ) {
    department = 'Engineering';
  }

  let minSalary: number | null = null;
  const croreMatch = lower.match(
    /(?:over|above|at least|minimum|min|>=|>|₹|rs\.?|inr)?\s*(\d{1,2}(?:\.\d+)?)\s*(?:crores?|cr)\b/,
  );
  const lakhMatch = lower.match(
    /(?:over|above|at least|minimum|min|>=|>|₹|rs\.?|inr)?\s*(\d{1,3}(?:\.\d+)?)\s*(?:lakhs?|lacs?|lpa|\bl\b)/,
  );
  const fullInrMatch = lower.match(/\b(\d{1,2}),(\d{2}),(\d{3})\b/);
  const plainNumMatch = lower.match(
    /(?:over|above|at least|minimum|min|₹|rs\.?)\s*(\d{6,8})\b/,
  );

  if (croreMatch) {
    const parsed = Math.round(Number(croreMatch[1]) * 10000000);
    if (parsed >= 300000 && parsed <= 50000000) minSalary = parsed;
  } else if (lakhMatch) {
    const parsed = Math.round(Number(lakhMatch[1]) * 100000);
    if (parsed >= 300000 && parsed <= 50000000) minSalary = parsed;
  } else if (fullInrMatch) {
    const parsed = Number(`${fullInrMatch[1]}${fullInrMatch[2]}${fullInrMatch[3]}`);
    if (parsed >= 300000 && parsed <= 50000000) minSalary = parsed;
  } else if (plainNumMatch) {
    const parsed = Number(plainNumMatch[1]);
    if (parsed >= 300000 && parsed <= 50000000) minSalary = parsed;
  }

  const matchedLocations: string[] = [];
  for (const [regex, canonical] of REGION_PATTERNS) {
    if (regex.test(lower)) {
      if (canonical === 'India' && matchedLocations.length > 0) continue;
      if (canonical === 'NCR' && matchedLocations.includes('Delhi NCR')) continue;
      if (
        canonical === 'Delhi' &&
        (matchedLocations.includes('Delhi NCR') ||
          matchedLocations.includes('Gurugram') ||
          matchedLocations.includes('Noida'))
      ) {
        continue;
      }
      if (!matchedLocations.includes(canonical)) {
        matchedLocations.push(canonical);
      }
    }
  }
  const location = matchedLocations.slice(0, 3).join(' or ');

  const mentionedCompanies = extractMentionedCompanies(lower);
  let query = mentionedCompanies.length === 1 ? mentionedCompanies[0] : '';

  if (!query && mentionedCompanies.length === 0) {
    for (const [regex, canonicalKw] of SPECIFIC_KEYWORDS) {
      if (regex.test(lower)) {
        query = canonicalKw;
        break;
      }
    }
  }

  const hasStrongSignal = Boolean(
    location ||
      department !== 'All' ||
      workMode !== 'All' ||
      seniority !== 'All' ||
      minSalary !== null ||
      query ||
      mentionedCompanies.length > 0,
  );

  return {
    filters: {query, location, department, workMode, seniority, minSalary},
    hasStrongSignal,
    mentionedCompanies,
  };
}

function uniqueNames(jobs: JobListing[], max = 4): string {
  const names = Array.from(new Set(jobs.map((j) => j.companyName)));
  const head = names.slice(0, max).join(', ');
  return names.length > max ? `${head}, and ${names.length - max} more` : head;
}

function emptyFilters(): VoiceFilterCriteria {
  return {
    query: '',
    location: '',
    department: 'All',
    workMode: 'All',
    seniority: 'All',
    minSalary: null,
  };
}

/**
 * Analyzes what the user is actually asking and returns a direct, tailored answer
 * or flags open-ended / analytical questions for the server-side Gemini AI endpoint.
 */
export function analyzeVoiceQuestion(
  transcript: string,
  jobs: JobListing[],
  companies: Company[],
): VoiceQuestionAnalysis {
  const trimmed = transcript.trim();
  const lower = trimmed.toLowerCase();
  const parsed = parseVoiceQueryInstant(trimmed);
  const {filters, mentionedCompanies} = parsed;

  // Detect open-ended reasoning ("why", "should I", "how to prepare", "tips", "explain", "difference between tech")
  const isAdvisoryOrReasoning =
    /\b(why|should i|better for me|recommend|advice|tips?|prepare|preparation|interview|resume|cv|cover letter|self[- ]?intro|introduce yourself|career path|switch|future of|trend|learn first|roadmap|explain|what is|who is|who invented|write me|help me)\b/.test(
      lower,
    );

  // 1) Two-company comparison ("Compare TCS and Infosys", "PhonePe vs Razorpay")
  const isCompare =
    mentionedCompanies.length >= 2 ||
    /\b(compare|comparison|versus|vs\.?|difference between|better than)\b/.test(lower);
  if (isCompare && mentionedCompanies.length >= 2) {
    const [nameA, nameB] = mentionedCompanies;
    const compA = companies.find((c) => c.name === nameA);
    const compB = companies.find((c) => c.name === nameB);
    const jobsA = jobs.filter((j) => j.companyName === nameA);
    const jobsB = jobs.filter((j) => j.companyName === nameB);

    if (compA && compB) {
      const rangeStr = (list: JobListing[]) => {
        if (list.length === 0) return 'no open roles listed right now';
        const min = Math.min(...list.map((j) => j.salaryMin));
        const max = Math.max(...list.map((j) => j.salaryMax));
        return `${list.length} open ${list.length === 1 ? 'role' : 'roles'} paying ${formatSalaryRange(min, max, 'INR')}`;
      };
      const reply = `${compA.name} is headquartered in ${compA.hq} (founded ${compA.founded}, ${compA.teamSize}) with ${rangeStr(jobsA)}. ${compB.name} is headquartered in ${compB.hq} (founded ${compB.founded}, ${compB.teamSize}) with ${rangeStr(jobsB)}. ${compA.name} focuses on ${compA.industry}, while ${compB.name} focuses on ${compB.industry}.`;
      return {
        intent: 'compare',
        filters: emptyFilters(),
        spokenReply: reply,
        relevantJobIds: [...jobsA, ...jobsB].map((j) => j.id),
        needsAi: isAdvisoryOrReasoning,
      };
    }
  }

  // 2) Highest / best paying roles
  if (
    /\b(highest|best|top|max|maximum|most)\s+(?:paying|pay|salary|salaries|package|ctc|compensation)\b/.test(
      lower,
    ) ||
    /\bwho pays (?:the )?(?:most|highest|best)\b/.test(lower)
  ) {
    const scoped = filterJobsByCriteria(jobs, {
      ...filters,
      query: mentionedCompanies.length === 1 ? mentionedCompanies[0] : filters.query,
    });
    const pool = scoped.length > 0 ? scoped : jobs;
    const sorted = [...pool].sort((a, b) => b.salaryMax - a.salaryMax).slice(0, 3);
    const summary = sorted
      .map(
        (j) =>
          `${j.companyName} (${j.title} in ${j.location.split(',')[0]}, ${formatSalaryRange(j.salaryMin, j.salaryMax, j.currency)})`,
      )
      .join('; ');
    return {
      intent: 'highest_salary',
      filters: scoped.length > 0 ? filters : emptyFilters(),
      spokenReply: `The highest-paying openings${filters.location ? ` in ${filters.location}` : ''} are: ${summary}.`,
      relevantJobIds: sorted.map((j) => j.id),
      needsAi: false,
    };
  }

  // 3) Salary lookup for a specific company, city, or skill
  if (
    /\b(salary|salaries|package|ctc|pay|pays|paying|compensation|earn|how much)\b/.test(lower) &&
    !filters.minSalary
  ) {
    const matches = filterJobsByCriteria(jobs, filters);
    if (matches.length > 0) {
      const min = Math.min(...matches.map((j) => j.salaryMin));
      const max = Math.max(...matches.map((j) => j.salaryMax));
      const subject =
        mentionedCompanies.length === 1
          ? `at ${mentionedCompanies[0]}`
          : filters.location
            ? `in ${filters.location}`
            : filters.query
              ? `for ${filters.query} roles`
              : filters.department !== 'All'
                ? `in ${filters.department}`
                : 'across active roles';
      const detail = matches
        .slice(0, 2)
        .map((j) => `${j.title} (${formatSalaryRange(j.salaryMin, j.salaryMax, j.currency)})`)
        .join(' and ');
      return {
        intent: 'salary_lookup',
        filters,
        spokenReply: `Pay ${subject} ranges from ${formatSalaryRange(min, max, 'INR')}. For example: ${detail}.`,
        relevantJobIds: matches.map((j) => j.id),
        needsAi: false,
      };
    }
  }

  // 4) Entry-level / fresher / junior / mid-level questions
  if (/\b(fresher|freshers|entry[- ]?level|beginner|junior|graduate|starter|no experience|0 years|low experience)\b/.test(lower)) {
    const midJobs = jobs
      .filter((j) => j.seniority === 'Mid-level')
      .sort((a, b) => a.salaryMin - b.salaryMin);
    const list = midJobs.length > 0 ? midJobs : jobs.slice(0, 3);
    const detail = list
      .slice(0, 3)
      .map(
        (j) =>
          `${j.companyName} (${j.title}, ${j.location.split(',')[0]}, ${formatSalaryRange(j.salaryMin, j.salaryMax, j.currency)})`,
      )
      .join('; ');
    return {
      intent: 'entry_level',
      filters: {...emptyFilters(), seniority: 'Mid-level'},
      spokenReply: `For early-career candidates, the most accessible active listings right now are Mid-level roles at: ${detail}. For fresher campus drives, also check the official careers links on each company page.`,
      relevantJobIds: list.map((j) => j.id),
      needsAi: false,
    };
  }

  // 5) Equity / RSU / ESOP / stock / benefits questions
  if (/\b(esop|esops|rsu|rsus|espp|stock|equity|shares|bonus|benefits?|perks?)\b/.test(lower)) {
    const equityJobs = jobs.filter((j) =>
      /esop|rsu|espp|equity/i.test(j.equity),
    );
    const targetJobs =
      mentionedCompanies.length === 1
        ? jobs.filter((j) => j.companyName === mentionedCompanies[0])
        : equityJobs;
    if (mentionedCompanies.length === 1) {
      const comp = companies.find((c) => c.name === mentionedCompanies[0]);
      if (comp) {
        return {
          intent: 'equity_benefits',
          filters: {...emptyFilters(), query: comp.name},
          spokenReply: `Key benefits at ${comp.name} include: ${comp.benefits.slice(0, 3).join('; ')}.`,
          relevantJobIds: targetJobs.map((j) => j.id),
          needsAi: false,
        };
      }
    }
    if (equityJobs.length > 0) {
      const companiesWithEquity = Array.from(
        new Set(equityJobs.map((j) => `${j.companyName} (${j.equity})`)),
      ).join(', ');
      return {
        intent: 'equity_benefits',
        filters: emptyFilters(),
        spokenReply: `Companies offering equity, RSUs, ESOPs, or stock plans on listed roles include: ${companiesWithEquity}.`,
        relevantJobIds: equityJobs.map((j) => j.id),
        needsAi: false,
      };
    }
  }

  // 6) Skills & requirements questions ("What skills do I need for PhonePe / AI / TCS?")
  if (/\b(skills?|requirements?|qualifications?|tech stack|technologies|tools?|what do i need|must know)\b/.test(lower)) {
    const matches = filterJobsByCriteria(jobs, filters);
    if (matches.length > 0) {
      const skillSet = Array.from(new Set(matches.flatMap((j) => j.skills))).slice(0, 8);
      const target =
        mentionedCompanies.length === 1
          ? mentionedCompanies[0]
          : filters.department !== 'All'
            ? `${filters.department} roles`
            : filters.query
              ? `${filters.query} roles`
              : 'matching openings';
      return {
        intent: 'skills_advice',
        filters,
        spokenReply: `For ${target}, hiring teams look for: ${skillSet.join(', ')}.`,
        relevantJobIds: matches.map((j) => j.id),
        needsAi: isAdvisoryOrReasoning,
      };
    }
  }

  // 7) Company info / HQ / offices / website / founded / size
  if (
    mentionedCompanies.length === 1 &&
    /\b(about|tell me|info|details|where is|hq|headquarter|office|offices|location|locations|founded|when was|size|how big|employees?|website|careers|link|portal)\b/.test(
      lower,
    )
  ) {
    const comp = companies.find((c) => c.name === mentionedCompanies[0]);
    if (comp) {
      const compJobs = jobs.filter((j) => j.companyName === comp.name);
      const isOfficeAsk = /\b(where|hq|headquarter|office|offices|location|locations)\b/.test(lower);
      const isSizeAsk = /\b(size|how big|employees?|people|founded|when)\b/.test(lower);
      const isLinkAsk = /\b(website|careers|link|portal|official)\b/.test(lower);

      let reply: string;
      if (isOfficeAsk) {
        reply = `${comp.name} is headquartered in ${comp.hq}, with major Indian offices in ${comp.offices.join(', ')}. Click Company below to view the live Google Maps pin.`;
      } else if (isSizeAsk) {
        reply = `${comp.name} was founded in ${comp.founded} and has ${comp.teamSize}. It is headquartered in ${comp.hq}.`;
      } else if (isLinkAsk) {
        reply = `${comp.name}’s official careers portal is ${comp.websiteLabel}. You can also apply directly to ${compJobs.length} open ${compJobs.length === 1 ? 'role' : 'roles'} here on HireAI.`;
      } else {
        reply = `${comp.name} (${comp.industry}, founded ${comp.founded}) is headquartered in ${comp.hq} with ${comp.teamSize}. ${comp.summary} It currently has ${compJobs.length} open ${compJobs.length === 1 ? 'role' : 'roles'} listed here.`;
      }
      return {
        intent: 'company_info',
        filters: {...emptyFilters(), query: comp.name},
        spokenReply: reply,
        relevantJobIds: compJobs.map((j) => j.id),
        needsAi: false,
      };
    }
  }

  // 8) App help ("how to apply", "live map", "translate")
  if (/\b(how (?:do|can) i apply|where (?:is|are) the maps?|live location|directions|translate|languages?)\b/.test(lower)) {
    let reply =
      'Tap Apply next to any role to open the application form along with the exact live Google Maps office location. ';
    if (/translate|language/.test(lower)) {
      reply =
        'Switch to the Live Translate tab at the top of this window to translate your speech in real time into Telugu, Hindi, Tamil, Kannada, Malayalam, Bengali, and more.';
    } else if (/map|location|direction/.test(lower)) {
      reply =
        'Open the Companies page to see all 12 Indian companies pinned live on Google Maps with city filters, GPS directions, and exact campus addresses.';
    }
    return {
      intent: 'app_help',
      filters: emptyFilters(),
      spokenReply: reply,
      relevantJobIds: [],
      needsAi: false,
    };
  }

  // 9) Cities overview ("which cities", "all locations", "where are jobs")
  if (
    !filters.location &&
    /\b(which cities|what cities|all cities|what locations|which locations|where are the jobs|available cities|cities available)\b/.test(
      lower,
    )
  ) {
    const cityCounts = new Map<string, number>();
    for (const j of jobs) {
      const city = j.location.split(',')[0].trim();
      cityCounts.set(city, (cityCounts.get(city) ?? 0) + 1);
    }
    const breakdown = Array.from(cityCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([city, count]) => `${city} (${count})`)
      .join(', ');
    return {
      intent: 'city_overview',
      filters: emptyFilters(),
      spokenReply: `Active openings span ${cityCounts.size} Indian cities: ${breakdown}.`,
      relevantJobIds: jobs.map((j) => j.id),
      needsAi: false,
    };
  }

  // 10) Count / summary question ("how many jobs / companies?")
  if (/\b(how many|total number|count of)\b/.test(lower)) {
    const scoped = filterJobsByCriteria(jobs, filters);
    const uniqueComps = new Set(scoped.map((j) => j.companyName));
    const where = filters.location ? ` in ${filters.location}` : '';
    const what =
      filters.department !== 'All'
        ? `${filters.department} `
        : filters.query
          ? `${filters.query} `
          : '';
    return {
      intent: 'count_summary',
      filters,
      spokenReply: `There are currently ${scoped.length} open ${what}${scoped.length === 1 ? 'role' : 'roles'} across ${uniqueComps.size} ${uniqueComps.size === 1 ? 'company' : 'companies'}${where}: ${uniqueNames(scoped, 5)}.`,
      relevantJobIds: scoped.map((j) => j.id),
      needsAi: false,
    };
  }

  // 11) If it's an advisory / reasoning / general question (or has NO clear filter signal),
  // route directly to our AI endpoint (/api/voice-ask) so Gemini truly analyzes & answers!
  if (isAdvisoryOrReasoning || !parsed.hasStrongSignal) {
    const fallbackMatches = parsed.hasStrongSignal
      ? filterJobsByCriteria(jobs, filters)
      : [];
    return {
      intent: 'open_question',
      filters: parsed.hasStrongSignal ? filters : emptyFilters(),
      spokenReply: '',
      relevantJobIds: fallbackMatches.map((j) => j.id),
      needsAi: true,
    };
  }

  // 12) Specific filtered job search — give a tailored, role-specific reply (never generic!)
  const matches = filterJobsByCriteria(jobs, filters);
  const bits: string[] = [];
  if (filters.seniority !== 'All') bits.push(filters.seniority.toLowerCase());
  if (filters.workMode !== 'All') bits.push(filters.workMode.toLowerCase());
  if (filters.department !== 'All') bits.push(filters.department);
  if (filters.query) bits.push(filters.query);
  const desc = bits.length > 0 ? bits.join(' ') : 'open';
  const locText = filters.location ? ` in ${filters.location}` : '';
  const payText = filters.minSalary
    ? ` paying ₹${(filters.minSalary / 100000).toFixed(1).replace(/\.0$/, '')}L+`
    : '';

  if (matches.length === 0) {
    return {
      intent: 'filtered_search',
      filters,
      spokenReply: `I couldn't find any ${desc} roles${locText}${payText}. Try clearing one filter, lowering the salary floor, or checking nearby hubs like Bengaluru, Hyderabad, Mumbai, Pune, Chennai, or Noida.`,
      relevantJobIds: [],
      needsAi: false,
    };
  }

  const topHighlights = matches
    .slice(0, 3)
    .map(
      (j) =>
        `${j.title} at ${j.companyName} (${j.location.split(',')[0]}, ${formatSalaryRange(j.salaryMin, j.salaryMax, j.currency)})`,
    )
    .join('; ');
  const moreNote =
    matches.length > 3 ? ` Plus ${matches.length - 3} more below.` : '';

  return {
    intent: 'filtered_search',
    filters,
    spokenReply: `Found ${matches.length} ${desc} ${matches.length === 1 ? 'role' : 'roles'}${locText}${payText}: ${topHighlights}.${moreNote}`,
    relevantJobIds: matches.map((j) => j.id),
    needsAi: false,
  };
}
