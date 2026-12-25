"use client";

import { PencilIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { ProjectForm } from "./project-form";

// Closing the dialog unmounts the form, so it opens with the saved values again next time.
export function EditProjectDialog({
  project,
}: {
  project: { id: string; name: string; description: string | null };
}) {
  const t = useTranslations("projects");
  const tConfirm = useTranslations("confirm");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <PencilIcon />
        {t("edit")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("edit")}</DialogTitle>
        </DialogHeader>
        <ProjectForm
          project={project}
          onSaved={close}
          cancel={<DialogClose>{tConfirm("cancel")}</DialogClose>}
        />
      </DialogContent>
    </Dialog>
  );
}
