import {
  useGetTask, getGetTaskQueryKey, useUpdateTask, useDeleteTask,
  useListTags, useAddTagToTask, useRemoveTagFromTask,
  useListSubtasks, getListSubtasksQueryKey, useCreateSubtask, useUpdateSubtask, useDeleteSubtask,
  useListTaskActivities, getListTaskActivitiesQueryKey, useAddTaskComment, useDeleteTaskActivity,
} from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Trash, CheckSquare, Plus, X, MessageSquare, Clock, Send } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Checkbox } from "@/components/ui/checkbox";

function timeAgo(date: string | Date): string {
  const now = Date.now();
  const then = new Date(date).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(date).toLocaleDateString();
}

const ACTIVITY_ICONS: Record<string, string> = {
  created: "✨",
  status_changed: "🔄",
  priority_changed: "⚡",
  title_changed: "✏️",
  comment: "💬",
};

export function TaskDetailSheet({
  taskId,
  open,
  onOpenChange,
}: {
  taskId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const { data: task, isLoading } = useGetTask(taskId as number, {
    query: { enabled: !!taskId, queryKey: getGetTaskQueryKey(taskId as number) },
  });

  const { data: allTags } = useListTags();

  const { data: subtasks } = useListSubtasks(taskId as number, {
    query: { enabled: !!taskId, queryKey: getListSubtasksQueryKey(taskId as number) },
  });

  const { data: activities } = useListTaskActivities(taskId as number, {
    query: { enabled: !!taskId, queryKey: getListTaskActivitiesQueryKey(taskId as number) },
  });

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const addTag = useAddTagToTask();
  const removeTag = useRemoveTagFromTask();
  const createSubtask = useCreateSubtask();
  const updateSubtask = useUpdateSubtask();
  const deleteSubtask = useDeleteSubtask();
  const addComment = useAddTaskComment();
  const deleteActivity = useDeleteTaskActivity();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<string>("medium");
  const [status, setStatus] = useState<string>("todo");
  const [showTagSelector, setShowTagSelector] = useState(false);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [commentText, setCommentText] = useState("");

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || "");
      setPriority(task.priority);
      setStatus(task.status);
    }
  }, [task]);

  const invalidateActivities = () =>
    queryClient.invalidateQueries({ queryKey: getListTaskActivitiesQueryKey(taskId as number) });

  const handleUpdate = () => {
    if (!taskId) return;
    updateTask.mutate(
      { id: taskId, data: { title, description, priority: priority as any, status: status as any } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetTaskQueryKey(taskId) });
          if (task) queryClient.invalidateQueries({ queryKey: ["/api/boards", task.boardId] });
          invalidateActivities();
        },
      }
    );
  };

  const handleDelete = () => {
    if (!taskId || !task) return;
    deleteTask.mutate(
      { id: taskId },
      {
        onSuccess: () => {
          onOpenChange(false);
          queryClient.invalidateQueries({ queryKey: ["/api/boards", task.boardId] });
        },
      }
    );
  };

  const handleAddTag = (tagId: number) => {
    if (!taskId) return;
    addTag.mutate(
      { taskId, tagId },
      { onSuccess: () => { queryClient.invalidateQueries({ queryKey: getGetTaskQueryKey(taskId) }); setShowTagSelector(false); } }
    );
  };

  const handleRemoveTag = (tagId: number) => {
    if (!taskId) return;
    removeTag.mutate({ taskId, tagId }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetTaskQueryKey(taskId) }) });
  };

  const handleCreateSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskId || !newSubtaskTitle.trim()) return;
    createSubtask.mutate(
      { taskId, data: { title: newSubtaskTitle } },
      {
        onSuccess: () => {
          setNewSubtaskTitle("");
          queryClient.invalidateQueries({ queryKey: getListSubtasksQueryKey(taskId) });
          queryClient.invalidateQueries({ queryKey: getGetTaskQueryKey(taskId) });
          if (task) queryClient.invalidateQueries({ queryKey: ["/api/boards", task.boardId] });
        },
      }
    );
  };

  const handleToggleSubtask = (subtaskId: number, completed: boolean) => {
    if (!taskId) return;
    updateSubtask.mutate(
      { taskId, id: subtaskId, data: { completed } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSubtasksQueryKey(taskId) });
          queryClient.invalidateQueries({ queryKey: getGetTaskQueryKey(taskId) });
          if (task) queryClient.invalidateQueries({ queryKey: ["/api/boards", task.boardId] });
        },
      }
    );
  };

  const handleDeleteSubtask = (subtaskId: number) => {
    if (!taskId) return;
    deleteSubtask.mutate(
      { taskId, id: subtaskId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListSubtasksQueryKey(taskId) });
          queryClient.invalidateQueries({ queryKey: getGetTaskQueryKey(taskId) });
          if (task) queryClient.invalidateQueries({ queryKey: ["/api/boards", task.boardId] });
        },
      }
    );
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskId || !commentText.trim()) return;
    addComment.mutate(
      { taskId, data: { content: commentText.trim() } },
      {
        onSuccess: () => {
          setCommentText("");
          invalidateActivities();
        },
      }
    );
  };

  const handleDeleteComment = (activityId: number) => {
    if (!taskId) return;
    deleteActivity.mutate(
      { taskId, id: activityId },
      { onSuccess: invalidateActivities }
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md overflow-y-auto border-l border-border bg-card">
        <SheetHeader>
          <SheetTitle>Edit Task</SheetTitle>
          <SheetDescription>Update task details, tags, and status.</SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div className="py-6 space-y-4">
            <div className="h-8 bg-muted animate-pulse rounded w-3/4"></div>
            <div className="h-24 bg-muted animate-pulse rounded w-full"></div>
          </div>
        ) : task ? (
          <div className="py-6 space-y-6">
            <div className="space-y-2">
              <Input
                value={title}
                onChange={e => setTitle(e.target.value)}
                onBlur={handleUpdate}
                className="font-bold text-lg border-0 px-0 h-auto rounded-none focus-visible:ring-0 shadow-none bg-transparent"
                placeholder="Task title"
              />
            </div>

            <div className="flex flex-wrap gap-2 items-center min-h-8">
              {task.tags?.map(tag => (
                <Badge key={tag.id} style={{ backgroundColor: tag.color, color: "#fff" }} className="flex items-center gap-1 pl-2 pr-1 py-0.5">
                  {tag.name}
                  <button onClick={() => handleRemoveTag(tag.id)} className="hover:bg-black/20 rounded-full p-0.5">
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              ))}
              {showTagSelector ? (
                <Select onValueChange={val => handleAddTag(parseInt(val))} open={true} onOpenChange={o => !o && setShowTagSelector(false)}>
                  <SelectTrigger className="h-6 text-xs w-[120px]">
                    <SelectValue placeholder="Select tag" />
                  </SelectTrigger>
                  <SelectContent>
                    {allTags?.filter(t => !task.tags?.find(tt => tt.id === t.id)).map(tag => (
                      <SelectItem key={tag.id} value={tag.id.toString()}>
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: tag.color }} />
                          {tag.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Button variant="outline" size="sm" className="h-6 text-xs px-2 border-dashed" onClick={() => setShowTagSelector(true)}>
                  <Plus className="w-3 h-3 mr-1" /> Add tag
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 border-y py-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Status</label>
                <Select value={status} onValueChange={val => { setStatus(val); setTimeout(handleUpdate, 0); }}>
                  <SelectTrigger className="h-8 text-sm border-0 bg-muted/50"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todo">To Do</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="in_review">In Review</SelectItem>
                    <SelectItem value="done">Done</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Priority</label>
                <Select value={priority} onValueChange={val => { setPriority(val); setTimeout(handleUpdate, 0); }}>
                  <SelectTrigger className="h-8 text-sm border-0 bg-muted/50"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                onBlur={handleUpdate}
                className="min-h-[100px] bg-muted/20 border-border resize-none"
                placeholder="Add a more detailed description..."
              />
            </div>

            <div className="space-y-3">
              <label className="text-sm font-medium flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-muted-foreground" />
                Subtasks ({task.completedSubtaskCount || 0}/{task.subtaskCount || 0})
              </label>
              <div className="space-y-2">
                {subtasks?.map(st => (
                  <div key={st.id} className="flex items-center gap-3 p-2 border border-transparent hover:border-border rounded group transition-colors">
                    <Checkbox checked={st.completed} onCheckedChange={checked => handleToggleSubtask(st.id, !!checked)} />
                    <div className={`flex-1 text-sm ${st.completed ? "line-through text-muted-foreground" : ""}`}>{st.title}</div>
                    <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => handleDeleteSubtask(st.id)}>
                      <X className="w-3 h-3 text-destructive" />
                    </Button>
                  </div>
                ))}
                <form onSubmit={handleCreateSubtask} className="flex gap-2 pt-2">
                  <Input
                    value={newSubtaskTitle}
                    onChange={e => setNewSubtaskTitle(e.target.value)}
                    placeholder="Add a subtask..."
                    className="h-8 text-sm"
                  />
                  <Button type="submit" size="sm" className="h-8" disabled={!newSubtaskTitle.trim() || createSubtask.isPending}>Add</Button>
                </form>
              </div>
            </div>

            {/* Activity Log */}
            <div className="space-y-3 border-t pt-5">
              <label className="text-sm font-medium flex items-center gap-2">
                <Clock className="w-4 h-4 text-muted-foreground" />
                Activity
                {activities && activities.length > 0 && (
                  <span className="text-xs text-muted-foreground font-normal">({activities.length})</span>
                )}
              </label>

              {/* Comment input */}
              <form onSubmit={handleAddComment} className="flex gap-2">
                <div className="flex-1 relative">
                  <MessageSquare className="absolute left-2.5 top-2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    value={commentText}
                    onChange={e => setCommentText(e.target.value)}
                    placeholder="Add a comment..."
                    className="h-8 text-sm pl-7"
                  />
                </div>
                <Button type="submit" size="sm" className="h-8 w-8 p-0" disabled={!commentText.trim() || addComment.isPending}>
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </form>

              {/* Activity list */}
              <div className="space-y-1">
                {!activities || activities.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">No activity yet.</p>
                ) : (
                  activities.map(activity => (
                    <div key={activity.id} className="group flex gap-2.5 py-2 px-1 rounded hover:bg-muted/40 transition-colors">
                      <span className="text-sm mt-0.5 select-none flex-none">{ACTIVITY_ICONS[activity.type] ?? "•"}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm leading-snug break-words">{activity.content}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{timeAgo(activity.createdAt)}</p>
                      </div>
                      {activity.type === "comment" && (
                        <button
                          onClick={() => handleDeleteComment(activity.id)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive flex-none mt-0.5"
                          title="Delete comment"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-2 flex justify-end border-t">
              <Button variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={handleDelete}>
                <Trash className="w-4 h-4 mr-2" />
                Delete Task
              </Button>
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
