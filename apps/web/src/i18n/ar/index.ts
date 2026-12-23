import common from "./common";
import home from "./home";
import legal from "./legal";
import auth from "./auth";
import account from "./account";
import schedule from "./schedule";
import matches from "./matches";
import tickets from "./tickets";
import pitches from "./pitches";

const ar = { common, home, legal, auth, account, schedule, matches, tickets, pitches };

export type Dictionary = typeof ar;
export default ar;
