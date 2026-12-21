import { isLocalRequestRequired, localRequestRequired } from "@/lib/mutation-api";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry, error }: { retry: () => void; error: unknown }) {
  return (
    <main className="mx-auto max-w-md py-24 text-center">
      <h1>Couldn’t load agent sources</h1>
      <p className="my-4">
        {isLocalRequestRequired(error)
          ? localRequestRequired
          : "Check that Agent Dashboard is running locally, then try again."}
      </p>
      <Button onClick={retry}>Try again</Button>
    </main>
  );
}
