export interface Department { name: string; wing: 'north' | 'south'; hue: number; decor: string }
export interface CompanyAmenity { kind: string; name: string; wing: 'north' | 'south'; w: number }
export const COMPANY: {
  name: string;
  short: string;
  title: string;
  tagline: string;
  departments: Department[];
  amenities: CompanyAmenity[];
  agentTeams: Record<string, string>;
  visits: { to: string; match: string }[];
};
export function departmentFor(typeOrRole?: string): string | undefined;
export function visitFor(activity?: string): string | null;
