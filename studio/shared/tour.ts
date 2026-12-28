/** The first day: a walk through the studio with the real things. Nothing here is played: every step waits until you really did it, and every step can be left out. */
export type Until = { see: string; word?: string } | { gone: string } | { click: true } | { room: string } | { keys: string } | { typed: number } | { more: 'ideas' | 'tasks' } | { tick: string } | { limits: true } | { running: true };
export interface Step {
  /** What the light falls on. Without it the whole window stays lit. */ at?: string; /** Only makes sense while this is on screen; otherwise the step is passed over. */ after?: string; word?: string; title: string; say: string; /** The one thing to do. Without `until` it is only looked at. */ todo?: string; until?: Until; /** It can be passed by without being asked twice, and says so. */ maybe?: string; /** Only where the flat is drawn live. */ live?: boolean; pose?: string; /** Costs real money. */ pays?: boolean; room?: string;
}
export interface Lesson { id: string; name: string; about: string; minutes: number; room: string; needs?: boolean; steps: Step[] }
export interface TourState { asked: boolean; done: string[]; /** Where you stopped, as chapter and step. */ at: string }
export const TOUR0: TourState = { asked: false, done: [], at: '' }, STAMP_MON = 20;

export const LESSONS: Lesson[] = [
  { id: 'flat', name: 'The flat', about: 'Turn it, walk through it', minutes: 1, room: 'shop', steps: [
    { at: '.homeview', title: 'This is a real room', say: 'You can turn the whole flat like something you hold in your hand.', todo: 'Hold the mouse button on an empty spot and drag.', until: { see: '.homeroom.turned' }, live: true, pose: 'hello' },
    { at: '.homeacts button[title^="A double"]', after: '.homeroom.turned', title: 'And back again', say: 'The wheel brings you nearer. A double click always puts the room back the way it was.', todo: 'Press "Usual view".', until: { gone: '.homeroom.turned' }, live: true },
    { at: '.homeacts [data-do=walk]', title: 'Go inside', say: 'You can also stand in it.', todo: 'Press "Walk in".', until: { see: '.strolling .stepout' }, live: true },
    { title: 'Look around', say: 'Drag to turn your head. A click on the floor takes you there, and a click on a thing uses it.', todo: 'Walk a few steps with W, A, S and D.', until: { keys: 'wasd' }, live: true, pose: 'happy' },
    { at: '.stepout', after: '.strolling', title: 'Back to the front', say: 'Escape does the same.', todo: 'Press "Step out".', until: { gone: '.strolling .stepout' }, live: true },
    { at: '.lightswitch', title: 'Day and evening', say: 'By itself the light follows your clock.', todo: 'Click the lamp once.', until: { click: true } },
    { at: '.plank', title: 'The shelf on the left', say: 'Every place has its own box here. The red arrows in the flat lead to the same places: the computer is Build, the pinboard is the Board.' } ] },
  { id: 'build', name: 'Your room', about: 'Move, turn and resize everything', minutes: 2, room: 'shop', steps: [
    { at: '.homeacts [data-do=build]', title: 'Everything here can be moved', say: 'Also what always stood here: the kitchen, the desk, the lamps.', todo: 'Press "Build and decorate".', until: { see: '.homeroom.deco .kitdrawer' } },
    { at: '.kittabs', after: '.homeroom.deco', title: 'Whole looks, or piece by piece', say: '"For me" furnishes the room for you and says the price first. In "Things" you choose yourself.', todo: 'Open "Things".', until: { see: '.kitside' } },
    { title: 'Take something', say: 'What you click gets a gold outline, and two small red handles: one turns it, one changes its size. Drag the thing itself to move it.', todo: 'Click the desk, the big plant or the fridge.', until: { see: '.thingacts' }, live: true, pose: 'carry' },
    { at: '.thingacts', after: '.thingacts', title: 'What you can do with it', say: 'Turn, make it larger, copy it, dye it, or put it away. Put away things wait in the "Store room" and cost nothing to take back.', todo: 'Change something about it.', until: { tick: 'house' }, live: true },
    { at: '.decobar button[title^="Take back"]', after: '.homeroom.deco', title: 'Nothing is final', say: 'Every change can be taken back, and mon you paid comes back too.', todo: 'Take it back.', until: { click: true }, live: true },
    { at: '.decobar', after: '.homeroom.deco', title: 'How you look at it', say: 'Turn it, go nearer, or tilt it freely in 3D. "Finds its place" lets things snap to where they fit. Switch it to "Free hand" and they stay exactly where you hold them, also in the air.' },
    { at: '.decotop .ice', after: '.homeroom.deco', title: 'Ready', say: 'It is kept by itself.', todo: 'Press "Done".', until: { gone: '.homeroom.deco' } } ] },
  { id: 'games', name: 'Your games', about: 'Bring them in, open several', minutes: 1, room: 'shop', steps: [
    { at: '.hung header', title: 'Bring in a game', say: '"Add a folder" hangs up a game. Its files stay where they are. "Work left elsewhere" finds what you began in the Claude app or in Claude Code, also when it ran out of usage there.', todo: 'Have a look, or go on.', maybe: 'Go on' },
    { at: '.twine .photo:not(.today) .shot', title: 'Open one', say: 'Each game has its own conversations, memory, limits and rules.', todo: 'Click a photo on the line.', until: { room: 'bench' }, maybe: 'I have no game yet' },
    { at: '.bar .tabs', room: '', title: 'Several at once', say: 'Open games lie side by side up here. They can all be at work at the same time. "All games" on the Board shows every one of them.', live: false } ] },
  { id: 'work', name: 'Build', about: 'Talk to Claude, see the price first', minutes: 3, room: 'bench', needs: true, steps: [
    { at: '.composer', title: 'Say it the way you would say it', say: 'Short is fine, spelling does not matter. Drop pictures, models or a whole film on it to show what you mean.', todo: 'Write something, for example: tell me what this game still needs.', until: { typed: 8 } },
    { at: '.composer .est', title: 'The price comes first', say: 'This is what the message will roughly cost, before anything is sent. The real price stands under the answer.', pose: 'rich' },
    { at: '.composer .tools > :nth-child(2)', title: 'How much he may do alone', say: 'He can ask before every change, change files by himself, or only make a plan. Dangerous things are always asked.' },
    { at: '.composer .tools > :nth-child(3)', title: 'Which Claude', say: '"Best fit" takes the cheapest one that does this well. You can also choose yourself, here and for how hard he thinks.' },
    { at: '.composer .sendbtn', title: 'Send it, if you like', say: 'This one is real, so it costs what it says. You can stop him any time, and still write to him while he works.', todo: 'Send it, or keep it for later.', until: { running: true }, maybe: 'Not now', pays: true },
    { at: '.panel .paneltop button', word: 'Changes', title: 'See what he does', say: '"Now" shows every step as it happens. "Files" is your game folder. "Changes" shows every line he touched, and takes back what you do not want.', todo: 'Open "Changes".', until: { click: true }, maybe: 'Go on' },
    { at: '.sidetop', title: 'New work', say: 'One conversation for one thing keeps it cheap. Old ones stay in this list. Point at one to delete it, and take it back from the bin for 30 days.', maybe: 'Go on' } ] },
  { id: 'ideas', name: 'Ideas', about: 'Think while he builds', minutes: 2, room: 'muse', needs: true, steps: [
    { at: '.composer', title: 'A second Claude, for thinking', say: 'Brainstorm here while the first one builds. He knows how far the game is, and he never disturbs the work.' , pose: 'think' },
    { title: 'Catch an idea anywhere', say: 'This works in every room, also in the middle of something.', todo: 'Press Ctrl, Shift and I.', until: { see: '.veil .board textarea' } },
    { at: '.veil .board', after: '.veil .board', title: 'Write it down', say: 'Rough is fine. It waits in the inbox of this game.', todo: 'Write an idea and keep it.', until: { more: 'ideas' }, maybe: 'I have none now' },
    { at: '.ideacol', room: 'board', title: 'From an idea to a task', say: '"Build it" puts an idea in the queue. You say when: at the next good moment, or right away.', todo: 'Look at your idea here.', maybe: 'Go on' },
    { at: '.roomhead', room: 'board', title: 'The bigger the better', say: '"Big job" plans a whole game, shows every step, and works through it with one budget. Finished work is checked before it counts as done.' } ] },
  { id: 'money', name: 'Money', about: 'Limits, credit, what it cost', minutes: 1, room: 'spending', steps: [
    { at: '.bar .wallet3', title: 'This is real money', say: 'The jar shows what is left today and empties while Claude works.', pose: 'rich' },
    { at: '.bar .purse3', title: 'This is not', say: 'Mon are only play money. You earn them with finished work and spend them on clothes and furniture.' },
    { at: '.till', title: 'What it came to', say: 'Counted from what Claude reports, per day, game, account and message.' },
    { at: '.page:has(input)', title: 'Your limits', say: 'For a message, a conversation, a game and a day. When one is reached, nothing new is sent. A step that already runs is still billed, so it can end a little above.', todo: 'Change a number and press "Save limits".', until: { limits: true }, maybe: 'It is fine as it is' } ] },
  { id: 'library', name: 'Library', about: 'References, memory, assets', minutes: 2, room: 'refs', steps: [
    { at: '.roomhead', title: 'Show him what you like', say: 'Pictures, films, websites, models. He studies each one once, remembers what makes it good, and uses it by himself when it fits.', maybe: 'Go on' },
    { at: '.flaps', title: 'Everything else you have', say: 'Assets finds free models, sounds and music. Files looks into anything. Skills is know-how he opens only when he needs it.' },
    { at: '.memlist, .memroom, .stage', room: 'memory', title: 'What he knows about you', say: 'Learned from your own words and old conversations. You can read, change or throw out every line. What he only guesses is marked as a guess.', pose: 'read' } ] },
  { id: 'film', name: 'Films', about: 'Cut a devlog without the work', minutes: 2, room: 'create', steps: [
    { at: '.formats', title: 'Start from a shape that works', say: 'Taken from 54 Roblox and devlog videos, second by second.', todo: 'Choose one.', until: { see: '.cutroom .tl' }, maybe: 'Not now', pose: 'film' },
    { at: '.cutroom', after: '.cutroom .tl', title: 'Or let him cut', say: '"Cut it for me" watches your takes and cuts them to your voice and the music. Then you change what you like, on the same timeline.' },
    { at: '.cutroom .tl', after: '.cutroom .tl', title: 'It checks itself', say: 'Before it is saved, the film is checked for what makes people say "AI slop": worn-out words, captions that jump, shots that go nowhere.' } ] },
  { id: 'stage', name: 'Kamishibai', about: 'Films made and posted by themselves', minutes: 2, room: 'stage', steps: [
    { at: '.stageside .tin', title: 'A sweet a day', say: 'The kamishibai man sold sweets before he told his story. In this tin is one film idea a day, made from your own work. It costs nothing.', todo: 'Shake the tin.', until: { see: '.dropnote' }, maybe: 'Go on' },
    { at: '.stageside .sidebox', title: 'Link your accounts', say: 'One key from Buffer links TikTok, Instagram, YouTube and more. You make it on their page and paste it once. It stays locked on this computer.', maybe: 'Later' },
    { at: '.stageroom .roomhead', title: 'Post a film', say: 'Choose a film and it writes a fitting text for every place. It waits in the line and goes out one a day, also every film you save, if you want.' },
    { at: '.stagetabs .many', title: 'Many at once', say: 'He thinks up several films that are really different, shows you the price, makes the missing shots with Blender, Roblox Studio or your game, and cuts them on this computer.', todo: 'Open "Make many".', until: { see: '.think, .stacktable, .stageblank' } },
    { at: '.stagetabs .goal', title: 'Make a wish', say: 'Likes, followers, Roblox favourites or Steam wishlists: give the daruma a number and he gets his first eye. On autopilot Claude cuts your recordings into clips, makes films and learns from the numbers, under a limit you set.', todo: 'Open "Goal".', until: { see: '.goalpage, .stageblank' } } ] },
  { id: 'tools', name: 'Tools', about: 'Blender, Roblox Studio and more', minutes: 1, room: 'tools', steps: [
    { at: '.shelves', title: 'His hands', say: 'Blender, Roblox Studio and other servers from your Claude apps show up here by themselves. A green lamp means it answers.' },
    { at: '.toolmain', title: 'Look inside', say: 'See what each one can do, what it did, and what went wrong. "Check" is free. You can add, change or switch off a server without touching a file.' } ] },
  { id: 'find', name: 'Find it', about: 'One key for everything', minutes: 1, room: '', steps: [
    { at: '.bar .finder', title: 'You never have to search', say: 'Games, conversations, memories, references, files and everything you can do.', todo: 'Press Ctrl and K.', until: { see: '.palette' } },
    { at: '.palette', after: '.palette', title: 'Type any word', say: 'Also "tutorial", if you want to see this again.', todo: 'Close it with Escape.', until: { gone: '.palette' }, pose: 'happy' } ] },
];
export const lesson = (id: string) => LESSONS.find((l) => l.id === id);
/** What comes next: the first chapter without a stamp, after the one just finished. */
export const nextLesson = (done: string[], after = '') => { const i = LESSONS.findIndex((l) => l.id === after), l = [...LESSONS.slice(i + 1), ...LESSONS.slice(0, i + 1)]; return l.find((x) => !done.includes(x.id)); };
export const tidyTour = (t: any): TourState => ({ asked: !!t?.asked, done: Array.isArray(t?.done) ? [...new Set<string>(t.done.filter((x: any) => typeof x === 'string' && !!lesson(x)))] : [], at: typeof t?.at === 'string' ? t.at.slice(0, 40) : '' });
