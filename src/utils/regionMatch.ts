import type {Department, JobListing, Seniority, WorkMode} from '../types';

export const REGION_ALIASES: Record<string, string[]> = {
  india: [
    'india',
    'mumbai',
    'maharashtra',
    'pune',
    'hyderabad',
    'telangana',
    'bengaluru',
    'bangalore',
    'karnataka',
    'delhi',
    'new delhi',
    'ncr',
    'gurugram',
    'gurgaon',
    'haryana',
    'noida',
    'uttar pradesh',
    'chennai',
    'tamil nadu',
    'kolkata',
    'west bengal',
    'ahmedabad',
    'gujarat',
    'jaipur',
    'rajasthan',
    'kochi',
    'cochin',
    'kerala',
    'chandigarh',
    'indore',
    'coimbatore',
    'nagpur',
    'lucknow',
    'bhubaneswar',
    'visakhapatnam',
    'vizag',
    'surat',
  ],
  'south india': [
    'hyderabad',
    'telangana',
    'bengaluru',
    'bangalore',
    'karnataka',
    'chennai',
    'tamil nadu',
    'kochi',
    'cochin',
    'kerala',
    'coimbatore',
    'visakhapatnam',
    'vizag',
    'mysuru',
    'mysore',
  ],
  'north india': [
    'delhi',
    'new delhi',
    'ncr',
    'gurugram',
    'gurgaon',
    'haryana',
    'noida',
    'uttar pradesh',
    'jaipur',
    'rajasthan',
    'chandigarh',
    'lucknow',
  ],
  'west india': ['mumbai', 'pune', 'maharashtra', 'ahmedabad', 'surat', 'gujarat', 'nagpur', 'goa'],
  'east india': ['kolkata', 'west bengal', 'bhubaneswar', 'odisha', 'guwahati', 'patna'],
  'delhi ncr': ['delhi', 'new delhi', 'ncr', 'gurugram', 'gurgaon', 'noida', 'faridabad', 'ghaziabad'],
  ncr: ['delhi', 'new delhi', 'ncr', 'gurugram', 'gurgaon', 'noida', 'faridabad', 'ghaziabad'],
  delhi: ['delhi', 'new delhi', 'ncr', 'gurugram', 'gurgaon', 'noida'],
  bangalore: ['bengaluru', 'bangalore', 'karnataka'],
  bengaluru: ['bengaluru', 'bangalore', 'karnataka'],
  gurgaon: ['gurugram', 'gurgaon', 'haryana', 'ncr', 'delhi'],
  gurugram: ['gurugram', 'gurgaon', 'haryana', 'ncr', 'delhi'],
  mumbai: ['mumbai', 'bombay', 'navi mumbai', 'thane', 'maharashtra'],
  hyderabad: ['hyderabad', 'secunderabad', 'telangana'],
  pune: ['pune', 'maharashtra'],
  chennai: ['chennai', 'madras', 'tamil nadu'],
  kolkata: ['kolkata', 'calcutta', 'west bengal'],
  ahmedabad: ['ahmedabad', 'gandhinagar', 'gujarat'],
  jaipur: ['jaipur', 'rajasthan'],
  kochi: ['kochi', 'cochin', 'ernakulam', 'kerala'],
  noida: ['noida', 'greater noida', 'uttar pradesh', 'ncr'],
  maharashtra: ['mumbai', 'pune', 'nagpur', 'thane', 'maharashtra'],
  telangana: ['hyderabad', 'secunderabad', 'warangal', 'telangana'],
  karnataka: ['bengaluru', 'bangalore', 'mysuru', 'mangaluru', 'karnataka'],
  'tamil nadu': ['chennai', 'coimbatore', 'madurai', 'tamil nadu'],
  gujarat: ['ahmedabad', 'surat', 'vadodara', 'gandhinagar', 'gujarat'],
  kerala: ['kochi', 'thiruvananthapuram', 'trivandrum', 'kozhikode', 'kerala'],
  rajasthan: ['jaipur', 'udaipur', 'jodhpur', 'rajasthan'],
  'west bengal': ['kolkata', 'durgapur', 'siliguri', 'west bengal'],
  haryana: ['gurugram', 'gurgaon', 'faridabad', 'haryana'],
  'uttar pradesh': ['noida', 'lucknow', 'kanpur', 'uttar pradesh'],
};

/**
 * Matches a job's location/workMode string against an Indian city, state, or region query.
 */
export function matchesLocationOrRegion(
  jobLocation: string,
  jobWorkMode: string,
  rawRegion: string,
): boolean {
  const cleaned = rawRegion.trim().toLowerCase();
  if (!cleaned) return true;

  const segments = cleaned
    .split(/\s*(?:\bor\b|,|\/|\|)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const haystack = `${jobLocation} ${jobWorkMode}`.toLowerCase();

  return segments.some((region) => {
    if (haystack.includes(region)) return true;

    const expanded = REGION_ALIASES[region];
    if (expanded) {
      return expanded.some((token) => {
        if (token.length <= 3) {
          const re = new RegExp(`\\b${token}\\b`, 'i');
          return re.test(haystack);
        }
        return haystack.includes(token);
      });
    }

    return false;
  });
}

export interface JobFilterCriteria {
  query?: string;
  location?: string;
  department?: 'All' | Department;
  workMode?: 'All' | WorkMode;
  seniority?: 'All' | Seniority;
  minSalary?: number | null;
}

export function filterJobsByCriteria(
  jobs: JobListing[],
  criteria: JobFilterCriteria,
): JobListing[] {
  const q = (criteria.query ?? '').trim().toLowerCase();
  const loc = (criteria.location ?? '').trim();
  const dept = criteria.department ?? 'All';
  const mode = criteria.workMode ?? 'All';
  const seniority = criteria.seniority ?? 'All';
  const minSalary =
    typeof criteria.minSalary === 'number' && criteria.minSalary > 0
      ? criteria.minSalary
      : null;

  return jobs.filter((job) => {
    if (dept !== 'All' && job.department !== dept) return false;
    if (mode !== 'All' && job.workMode !== mode) return false;
    if (seniority !== 'All' && job.seniority !== seniority) return false;
    if (minSalary !== null && job.salaryMax < minSalary) return false;
    if (loc && !matchesLocationOrRegion(job.location, job.workMode, loc)) return false;

    if (q) {
      const words = q
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length > 1);
      const hay = `${job.title} ${job.companyName} ${job.department} ${job.summary} ${job.skills.join(' ')} ${job.location} ${job.workMode} ${job.seniority}`.toLowerCase();
      if (!hay.includes(q) && !words.every((w) => hay.includes(w))) {
        return false;
      }
    }

    return true;
  });
}
