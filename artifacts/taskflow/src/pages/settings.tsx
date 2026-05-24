import { useListTags, useCreateTag, useDeleteTag, useUpdateTag } from "@workspace/api-client-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Trash, Edit2, Check, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

export default function Settings() {
  const { data: tags, isLoading } = useListTags();
  const createTag = useCreateTag();
  const deleteTag = useDeleteTag();
  const updateTag = useUpdateTag();
  const queryClient = useQueryClient();

  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#4f46e5");
  
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    createTag.mutate({ data: { name: newTagName, color: newTagColor } }, {
      onSuccess: () => {
        setNewTagName("");
        queryClient.invalidateQueries({ queryKey: ["/api/tags"] });
      }
    });
  };

  const handleDelete = (id: number) => {
    deleteTag.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/tags"] });
      }
    });
  };

  const handleUpdate = (id: number) => {
    if (!editName.trim()) return;
    updateTag.mutate({ id, data: { name: editName, color: editColor } }, {
      onSuccess: () => {
        setEditingId(null);
        queryClient.invalidateQueries({ queryKey: ["/api/tags"] });
      }
    });
  };

  return (
    <div className="p-6 md:p-10 max-w-4xl mx-auto w-full">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight mb-2">Settings</h1>
        <p className="text-muted-foreground">Manage workspace preferences and tags</p>
      </div>

      <div className="space-y-8">
        <section>
          <h2 className="text-xl font-semibold mb-4">Tags</h2>
          
          <form onSubmit={handleCreate} className="flex gap-3 mb-6">
            <Input 
              value={newTagName} 
              onChange={e => setNewTagName(e.target.value)} 
              placeholder="New tag name..." 
              className="max-w-xs"
            />
            <div className="flex items-center gap-2 border rounded-md px-2">
              <input 
                type="color" 
                value={newTagColor} 
                onChange={e => setNewTagColor(e.target.value)}
                className="w-6 h-6 border-0 p-0 rounded cursor-pointer"
              />
            </div>
            <Button type="submit" disabled={!newTagName.trim() || createTag.isPending}>Add Tag</Button>
          </form>

          <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
            {isLoading ? (
              <div className="p-4 text-center text-muted-foreground">Loading tags...</div>
            ) : tags?.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">No tags created yet.</div>
            ) : (
              <ul className="divide-y">
                {tags?.map(tag => (
                  <li key={tag.id} className="flex items-center justify-between p-4 hover:bg-muted/50 transition-colors">
                    {editingId === tag.id ? (
                      <div className="flex items-center gap-3 flex-1 mr-4">
                        <Input 
                          value={editName} 
                          onChange={e => setEditName(e.target.value)} 
                          className="h-8 max-w-[200px]"
                        />
                        <div className="flex items-center gap-2 border rounded-md px-2 h-8">
                          <input 
                            type="color" 
                            value={editColor} 
                            onChange={e => setEditColor(e.target.value)}
                            className="w-5 h-5 border-0 p-0 rounded cursor-pointer"
                          />
                        </div>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-green-600" onClick={() => handleUpdate(tag.id)}>
                          <Check className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditingId(null)}>
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <Badge style={{ backgroundColor: tag.color, color: '#fff' }}>{tag.name}</Badge>
                      </div>
                    )}
                    
                    {editingId !== tag.id && (
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" onClick={() => {
                          setEditingId(tag.id);
                          setEditName(tag.name);
                          setEditColor(tag.color);
                        }}>
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(tag.id)}>
                          <Trash className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}