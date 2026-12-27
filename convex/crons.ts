import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("delete unattached uploads", { hours: 1 }, internal.jobs.sweepUploads);
export default crons;
