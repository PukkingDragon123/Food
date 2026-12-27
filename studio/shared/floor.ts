/** One game on the floor where all games are worked on. */
export interface Stamp { id: string; state: string; round: number; at: number; step: string; faults: number; warns: number; read: boolean; files: number }
export interface Lane {
  projectId: string; name: string; kind: string; sessions: { id: string; title: string; status: string; task: string }[]; thinking: boolean; last: { id: string; title: string; updated: number; stamp: Stamp | null } | null;
  next: { id: string; title: string }[]; queued: number; review: { id: string; title: string; status: string; at: number; stamp: Stamp | null }[]; queue: boolean; line: boolean; job: { id: string; name: string; status: string; why: string } | null; today: number; usual: number;
}
export interface FloorView { lanes: Lane[]; atOnce: number; at: number; today: number; limit: number }
