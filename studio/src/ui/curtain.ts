/** The studio opens behind the loading screen. The curtain is lifted when the allowance has been seen; the room is laid out before that. */
let lift: () => void = () => {}, there: () => void = () => {}; export const lifted = new Promise<void>((r) => (lift = r)), liftCurtain = () => lift(), laid = new Promise<void>((r) => (there = r)), layOut = () => there();
