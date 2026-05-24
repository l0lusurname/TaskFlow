import { useListTasks, getListTasksQueryKey } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { TaskDetailSheet } from "@/components/task-detail-sheet";
import { Search } from "lucide-react";

export default function Tasks() {
  const [search, setSearch] = useState("");
  const { data: tasks, isLoading } = useListTasks({ search });
  
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'bg-red-500';
      case 'high': return 'bg-orange-500';
      case 'medium': return 'bg-blue-500';
      case 'low': return 'bg-gray-500';
      default: return 'bg-gray-500';
    }
  };

  return (
    <div className="p-6 md:p-10 max-w-6xl mx-auto w-full flex flex-col h-full">
      <div className="mb-6 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-2">All Tasks</h1>
          <p className="text-muted-foreground">Search and filter across all boards</p>
        </div>
        
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
          <Input 
            placeholder="Search tasks..." 
            className="pl-9"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="bg-card border rounded-xl overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground">Loading tasks...</div>
          ) : tasks?.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-lg font-medium">No tasks found</p>
              <p className="text-muted-foreground mt-1">Try adjusting your search</p>
            </div>
          ) : (
            <ul className="divide-y">
              {tasks?.map(task => (
                <li 
                  key={task.id} 
                  className="p-4 hover:bg-muted/50 cursor-pointer flex items-center justify-between gap-4 transition-colors"
                  onClick={() => setSelectedTaskId(task.id)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-medium truncate">{task.title}</h3>
                      {task.priority && (
                        <div className={`w-2 h-2 rounded-full ${getPriorityColor(task.priority)}`} title={`Priority: ${task.priority}`} />
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="capitalize">{task.status.replace('_', ' ')}</span>
                      {task.tags && task.tags.length > 0 && (
                        <>
                          <span>•</span>
                          <div className="flex gap-1">
                            {task.tags.map(t => (
                              <span key={t.id} style={{ color: t.color }}>#{t.name}</span>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <TaskDetailSheet 
        taskId={selectedTaskId} 
        open={selectedTaskId !== null} 
        onOpenChange={(open) => !open && setSelectedTaskId(null)} 
      />
    </div>
  );
}