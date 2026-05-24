import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { tasksTable } from "./tasks";

export const taskActivitiesTable = pgTable("task_activities", {
  id: serial("id").primaryKey(),
  taskId: integer("task_id").notNull().references(() => tasksTable.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TaskActivity = typeof taskActivitiesTable.$inferSelect;
export const insertTaskActivitySchema = z.object({
  taskId: z.number().int(),
  type: z.string(),
  content: z.string().min(1),
});
export type InsertTaskActivity = z.infer<typeof insertTaskActivitySchema>;
