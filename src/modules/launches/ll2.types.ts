export type Ll2LaunchKind = 'upcoming' | 'previous';

export interface Ll2Launch {
  id: string;
  name: string;
  net: string | null;
  status: { id: number; name: string; abbrev: string } | null;
  rocket: { configuration: { name: string; full_name?: string } | null } | null;
  pad: {
    name: string;
    location: { name: string } | null;
  } | null;
  mission: {
    name: string;
    description: string | null;
    orbit: { name: string } | null;
  } | null;
  image: { image_url: string | null } | string | null;
  webcast_live: boolean;
}

export interface Ll2Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
