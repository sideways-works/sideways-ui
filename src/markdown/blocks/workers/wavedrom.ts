// A worker of its own for the engine, which loads with it and nothing else.
import "./lockdown";
import { draw } from "../engines/wavedrom";
import { serve } from "./serve";

serve(draw);
