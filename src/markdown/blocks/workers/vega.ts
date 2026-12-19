// A worker of its own for the engine, which loads with it and nothing else.
import "./lockdown";
import { draw } from "../engines/vega";
import { serve } from "./serve";

serve(draw);
