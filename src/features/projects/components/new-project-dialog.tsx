"use client";

import { PlusIcon } from "lucide-react";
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

import { CreateProjectForm } from "./create-project-form";

// The form opens on demand so the page shows the projects first. Closing the dialog unmounts the
// form, so it opens empty again next time.
export function NewProjectDialog() {
  const t = useTranslations("projects");
  const tConfirm = useTranslations("confirm");
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <PlusIcon />
        {t("new")}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("new")}</DialogTitle>
        </DialogHeader>
        <CreateProjectForm
          onCreated={close}
          cancel={<DialogClose>{tConfirm("cancel")}</DialogClose>}
        />
      </DialogContent>
    </Dialog>
  );
}
