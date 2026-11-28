export type Diagnosis = {
  quality: "Boa" | "Regular" | "Fraca";
  opinion: string;
  risks: string[];
  limits: string;
};
export type DiagnosisResponse = { ok: true; diagnosis: Diagnosis } | { ok: false; error: string };
