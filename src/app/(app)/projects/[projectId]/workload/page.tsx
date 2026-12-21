import { WorkloadView } from "@/components/project/workload/workload-view";

export default async function ProjectWorkloadPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <WorkloadView projectId={projectId} />;
}
