/**
 * Schema barrel. Every domain schema module is re-exported here so that both
 * the Drizzle client (relational queries) and Drizzle Kit (migrations) see it.
 */
export * from "./auth";
export * from "./organizations";
export * from "./activity";
export * from "./clients";
export * from "./projects";
export * from "./tasks";
export * from "./finance";
export * from "./governance";
export * from "./automations";
