import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useDashboard } from "@/hooks/use-dashboard";
import { descendants } from "@/lib/filters";
import { exclude } from "@/lib/demo";
import type { Session } from "@/types/dashboard";

export function DeleteSession({ session, back }: { session: Session; back?: string }) {
  const [open, setOpen] = useState(false);
  const { source, data, save } = useDashboard();
  const navigate = useNavigate();
  const children = descendants(source.sessions, session.id).length;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label={"Delete session " + session.externalId}
        render={
          <Button
            variant={back ? "destructive" : "ghost"}
            size={back ? "default" : "icon"}
            className="hover:text-destructive"
          />
        }
      >
        <Trash2 />
        {back && "Delete session"}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Delete session?</DialogTitle>
        <DialogDescription>
          Remove {session.externalId}
          {children ? " and " + children + " related child sessions" : ""} from the dashboard? They
          will stay excluded until reimported in Settings.
        </DialogDescription>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (save(exclude(data, session.id), "Session excluded.")) {
                setOpen(false);
                if (back) navigate(back, { replace: true });
              }
            }}
          >
            Delete session
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
