import { isLocalRequestRequired, localRequestRequired } from "@/lib/mutation-api";
import { useRef, useState } from "react";
import { isAxiosError } from "axios";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { priceFields, pricingBody, type PricingBody, type PricingVersion } from "@/types/model";
import type { ApiResponse } from "@/types/response";
import { useCreateModelPricing } from "../hooks/use-create-model-pricing";
import { useUpdateModelPricing } from "../hooks/use-update-model-pricing";
import { PricingConfirmation } from "./pricing-confirmation";

type Props = {
  id: string;
  version: PricingVersion | null;
  versions: PricingVersion[];
  close: () => void;
  setSaving: (value: boolean) => void;
};
type Errors = Record<string, string>;
function fields(error: unknown): Errors {
  if (isLocalRequestRequired(error)) return { form: localRequestRequired };
  if (isAxiosError<ApiResponse<unknown>>(error)) {
    const response = error.response;
    if (!response || response.status === 502)
      return { form: "Could not reach Agent Dashboard. Check that the local server is running." };
    if (response.status === 409)
      return {
        effectiveFrom: "A pricing version already starts at this time. Choose another time.",
      };
    if (response?.status === 503)
      return { form: "The database is busy or unavailable. Try again." };
    if (response?.status === 404)
      return { form: "The model or pricing version is no longer available." };
    if (
      response?.status === 400 &&
      response.data?.success === false &&
      response.data.errorInfo.details.length
    )
      return Object.fromEntries(
        response.data.errorInfo.details.map(({ field, messages }) => [
          field || "form",
          messages.join(" "),
        ]),
      );
  }
  return { form: "Could not confirm the save. Check the pricing history before retrying." };
}
function localTime(at: number) {
  return format(at, "yyyy-MM-dd'T'HH:mm:ss.SSS");
}
export function PricingForm({ id, version, versions, close, setSaving }: Props) {
  const [original] = useState(() => version?.effectiveFrom ?? Date.now());
  const [time, setTime] = useState(() => localTime(original));
  const [rates, setRates] = useState(() =>
    Object.fromEntries(priceFields.map(([key]) => [key, version?.[key] ?? ""])),
  );
  const [errors, setErrors] = useState<Errors>({});
  const [review, setReview] = useState<PricingBody | null>(null);
  const create = useCreateModelPricing(id);
  const update = useUpdateModelPricing(id, version?.id ?? "");
  const mutation = version ? update : create;
  const saving = useRef(false);

  function validate() {
    const effectiveFrom = time === localTime(original) ? original : new Date(time).getTime();
    const result = pricingBody.safeParse({
      ...Object.fromEntries(priceFields.map(([key]) => [key, rates[key] || null])),
      effectiveFrom,
    });
    if (!result.success) {
      setErrors(
        Object.fromEntries(
          result.error.issues.map((issue) => [issue.path[0] ?? "form", issue.message]),
        ),
      );
      return;
    }
    if (
      time !== localTime(original) &&
      localTime(effectiveFrom).slice(0, 16) !== time.slice(0, 16)
    ) {
      setErrors({ effectiveFrom: "This time does not exist in your local time zone." });
      return;
    }
    if (versions.some((v) => v.id !== version?.id && v.effectiveFrom === effectiveFrom)) {
      setErrors({
        effectiveFrom: "A pricing version already starts at this time. Choose another time.",
      });
      return;
    }
    setErrors({});
    setReview(result.data);
  }
  async function save() {
    if (!review || saving.current) return;
    saving.current = true;
    setSaving(true);
    try {
      await mutation.mutateAsync(review);
      toast.add({
        type: "success",
        title: "Pricing saved",
        description: "Cost estimates now use the updated pricing history.",
      });
      close();
    } catch (error) {
      setReview(null);
      setErrors(fields(error));
    } finally {
      saving.current = false;
      setSaving(false);
    }
  }
  if (review)
    return (
      <PricingConfirmation
        versions={versions}
        version={version}
        body={review}
        back={() => setReview(null)}
        save={save}
        pending={mutation.isPending}
      />
    );
  return (
    <form
      className="grid gap-4 min-w-0"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        validate();
      }}
    >
      <h2>{version ? "Edit pricing version" : "Add pricing version"}</h2>
      <label className="grid gap-1">
        Effective from
        <Input
          type="datetime-local"
          step="0.001"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          aria-invalid={!!errors.effectiveFrom}
        />
        <small className="muted">{Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
        {errors.effectiveFrom && (
          <span className="form-error" role="alert">
            {errors.effectiveFrom}
          </span>
        )}
      </label>
      <p className="muted">
        Leave a field empty if its price is unknown. Enter 0 only when the category is free. Each
        version replaces all four rates.
      </p>
      {priceFields.map(([key, label]) => (
        <label className="grid gap-1" key={key}>
          {label}
          <Input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            className="mono"
            value={rates[key]}
            aria-invalid={!!errors[key]}
            onChange={(e) => setRates({ ...rates, [key]: e.target.value })}
          />
          {errors[key] && (
            <span className="form-error" role="alert">
              {errors[key]}
            </span>
          )}
        </label>
      ))}
      {errors.form && (
        <p className="form-error" role="alert">
          {errors.form}
        </p>
      )}
      <div className="flex flex-wrap gap-2 justify-end">
        <Button type="button" variant="outline" onClick={close}>
          Cancel
        </Button>
        <Button type="submit">Review changes</Button>
      </div>
    </form>
  );
}
