"use client";

import { useTranslations } from "next-intl";

import { ConfirmAction } from "@/components/confirm-action";
import { useRouter } from "@/i18n/navigation";

import { deleteProject } from "../actions";

export function DeleteProjectButton({ projectId, name }: { projectId: string; name: string }) {
  const t = useTranslations("projects");
  const router = useRouter();

  async function remove() {
    const error = await deleteProject(projectId);
    if (error) return error;
    router.push("/projects");
    return null;
  }

  return (
    <ConfirmAction
      triggerLabel={t("delete")}
      title={t("deleteTitle", { name })}
      description={t("deleteDescription")}
      confirmLabel={t("delete")}
      onConfirm={remove}
    />
  );
}
