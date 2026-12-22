// An oral exam as it is kept: held by the student's Claude, saved through the connector.
export interface OralQuestion { q: string; points: string[]; ref: string }
export interface OralAnswer { qi: number; followup: boolean; question: string; answer: string; score: number; comment: string; tip: string; missing: string[] }
