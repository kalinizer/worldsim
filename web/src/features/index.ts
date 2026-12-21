import type { SetUp } from "../feature";
import { setUp as alerts } from "./alerts";
import { setUp as city } from "./city";
import { setUp as construction } from "./construction";
import { setUp as faith } from "./faith";
import { setUp as globe } from "./globe";
import { setUp as god } from "./god";
import { setUp as graphs } from "./graphs";
import { setUp as idleMemory } from "./idle-memory";
import { setUp as landState } from "./land-state";
import { setUp as mapModes } from "./map-modes";
import { setUp as minimap } from "./minimap";
import { setUp as music } from "./music";
import { setUp as nightLights } from "./night-lights";
import { setUp as pacing } from "./pacing";
import { setUp as people } from "./people";
import { setUp as realmsList } from "./realms-list";
import { setUp as recap } from "./recap";
import { setUp as routes } from "./routes";
import { setUp as saga } from "./saga";
import { setUp as sites } from "./sites";
import { setUp as space } from "./space";
import { setUp as story } from "./story";
import { setUp as timeline } from "./timeline";
import { setUp as weather } from "./weather";
import { setUp as workshop } from "./workshop";
import { setUp as away } from "./away";
import { setUp as armies } from "./armies";
import { setUp as collapse } from "./collapse";
import { setUp as hamlets } from "./hamlets";
import { setUp as towers } from "./towers";
import { setUp as tombs } from "./tombs";
import { setUp as ghostBorders } from "./ghost-borders";
import { setUp as famine } from "./famine";
import { setUp as fog } from "./fog";
import { setUp as months } from "./months";
import { setUp as migrations } from "./migrations";
import { setUp as riverFlow } from "./river-flow";
import { setUp as genesis } from "./genesis";
import { setUp as wars } from "./wars";
import { setUp as speech } from "./speech";
import { setUp as region } from "./region";
import { setUp as disasterMarks } from "./disaster-marks";
import { setUp as landmarks } from "./landmarks";
import { setUp as sailChart } from "./sail-chart";
import { setUp as offscreen } from "./offscreen";
import { setUp as battlefields } from "./battlefields";
import { setUp as spotlight } from "./spotlight";
import { setUp as quakeShake } from "./quake-shake";

/** Every feature, in the order they start. Drawing order within a map layer follows it too. */
export const FEATURES: readonly SetUp[] = [
  globe,
  mapModes,
  weather,
  landState,
  nightLights,
  routes,
  sites,
  battlefields,
  construction,
  space,
  timeline,
  graphs,
  city,
  people,
  faith,
  music,
  alerts,
  god,
  recap,
  realmsList,
  idleMemory,
  away,
  armies,
  collapse,
  hamlets,
  towers,
  tombs,
  ghostBorders,
  famine,
  fog,
  months,
  migrations,
  riverFlow,
  genesis,
  wars,
  speech,
  region,
  disasterMarks,
  landmarks,
  sailChart,
  offscreen,
  minimap,
  spotlight,
  quakeShake,
  story,
  saga,
  workshop,
  pacing,
];
