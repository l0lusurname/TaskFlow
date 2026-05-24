import { pgTable, integer, primaryKey } from "drizzle-orm/pg-core";
import { tasksTable } from "./tasks";
import { tagsTable } from "./tags";

export const taskTagsTable = pgTable("task_tags", {
  taskId: integer("task_id").notNull().references(() => tasksTable.id, { onDelete: "cascade" }),
  tagId: integer("tag_id").notNull().references(() => tagsTable.id, { onDelete: "cascade" }),
}, (table) => [primaryKey({ columns: [table.taskId, table.tagId] })]);
