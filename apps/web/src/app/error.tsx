import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto max-w-md py-24 text-center">
      <h1>Couldn’t load agent sources</h1>
      <p className="my-4">Check that Agent Monitor is running, then try again.</p>
      <Button onClick={retry}>Try again</Button>
    </main>
  );
}
