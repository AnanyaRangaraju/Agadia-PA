"use client";

import { useEffect, useState } from "react";
import { fhirGet, loadSession, SmartSession } from "@/lib/smart";
import { buildPasSubmitParameters } from "@/lib/pasBundle";
import { CLIENT_PEER_API_KEY } from "@/lib/peerKey";

interface PatientInfo {
  id: string;
  name: string;
  birthDate?: string;
  gender?: string;
}

interface PasResult {
  preAuthId: string;
  status: string;
  reason: string;
  disposition: string;
}

const MOCK_PATIENT: PatientInfo = {
  id: "demo-patient-001",
  name: "Jordan Alvarez (demo - no SMART session)",
  birthDate: "1985-03-12",
  gender: "unspecified",
};

function humanNameFrom(resource: { name?: { text?: string; given?: string[]; family?: string }[] }) {
  const n = resource?.name?.[0];
  if (!n) return "Unknown Patient";
  if (n.text) return n.text;
  return [...(n.given || []), n.family].filter(Boolean).join(" ");
}

export default function DashboardPage() {
  const [session] = useState<SmartSession | null>(() => loadSession());
  const [patient, setPatient] = useState<PatientInfo | null>(null);
  const [loadingPatient, setLoadingPatient] = useState(true);
  const [patientError, setPatientError] = useState<string | null>(null);

  const [crdChecked, setCrdChecked] = useState(false);
  const [crdCard, setCrdCard] = useState<string | null>(null);

  const [form, setForm] = useState({
    itemRequested: "Adalimumab (specialty biologic)",
    ndcOrCpt: "J0135",
    diagnosisCode: "M06.9",
    diagnosisText: "Rheumatoid arthritis, unspecified",
    quantity: "2",
    priorTherapyDocumented: "yes",
    stepTherapyTriedAndFailed: "yes",
    clinicalRationale:
      "Patient failed 12-week trial of methotrexate with inadequate response; biologic therapy clinically indicated per plan step-therapy policy.",
  });

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<PasResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [history, setHistory] = useState<
    { id: string; status: string; patientName: string; itemRequested: string; createdAt: string }[]
  >([]);

  useEffect(() => {
    const s = session;

    async function loadPatient() {
      if (!s || !s.patient) {
        setPatient(MOCK_PATIENT);
        setLoadingPatient(false);
        return;
      }
      try {
        const resource = await fhirGet(s.iss, s.accessToken, `Patient/${s.patient}`);
        setPatient({
          id: s.patient,
          name: humanNameFrom(resource),
          birthDate: resource.birthDate,
          gender: resource.gender,
        });
      } catch (err) {
        setPatientError(err instanceof Error ? err.message : String(err));
        setPatient(MOCK_PATIENT);
      } finally {
        setLoadingPatient(false);
      }
    }
    loadPatient();
    refreshHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  async function refreshHistory() {
    try {
      const res = await fetch("/api/pas/list");
      const data = await res.json();
      setHistory(data.records || []);
    } catch {
      // non-fatal for the demo
    }
  }

  async function runCrdCheck() {
    setCrdChecked(true);
    try {
      const res = await fetch("/api/cds-services/order-select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: { patientId: patient?.id } }),
      });
      const data = await res.json();
      setCrdCard(data?.cards?.[0]?.summary || "No prior authorization required.");
    } catch {
      setCrdCard("Coverage Requirements Discovery service unavailable - proceeding assuming PA is required.");
    }
  }

  async function submitPriorAuth() {
    setSubmitting(true);
    setSubmitError(null);
    setResult(null);
    try {
      // Build a real Da Vinci PAS $submit payload (Parameters wrapping a Bundle of
      // Claim + Patient + QuestionnaireResponse) - this app acts as a peer system
      // authenticating to the PAS API with a shared credential, same shape as a
      // real EHR or pharmacy hub would.
      const pasParameters = buildPasSubmitParameters(
        {
          patientId: patient?.id || "unknown",
          patientName: patient?.name || "Unknown Patient",
          practitionerName: "Dr. Priya Nair, MD",
          insurerName: "Demo Health Plan",
          itemRequested: form.itemRequested,
          ndcOrCpt: form.ndcOrCpt,
          diagnosisCode: form.diagnosisCode,
          diagnosisText: form.diagnosisText,
          quantity: form.quantity,
          dtrAnswers: {
            prior_therapy_documented: form.priorTherapyDocumented,
            step_therapy_tried_and_failed: form.stepTherapyTriedAndFailed,
            clinical_rationale: form.clinicalRationale,
          },
        },
        `draft-${Date.now()}`
      );

      const res = await fetch("/api/fhir/Claim/$submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/fhir+json",
          "x-agadia-peer-key": CLIENT_PEER_API_KEY,
        },
        body: JSON.stringify(pasParameters),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(
          errBody?.issue?.[0]?.diagnostics || errBody.error || `Request failed with status ${res.status}`
        );
      }
      const data = await res.json();
      setResult(data);
      refreshHistory();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function refreshStatus() {
    if (!result?.preAuthId) return;
    const res = await fetch(`/api/fhir/Claim/${result.preAuthId}`, {
      headers: { "x-agadia-peer-key": CLIENT_PEER_API_KEY },
    });
    const data = await res.json();
    setResult(data);
  }

  async function resolvePendedCase(outcome: "approved" | "denied") {
    if (!result?.preAuthId) return;
    const res = await fetch(`/api/fhir/Claim/${result.preAuthId}/$resolve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-agadia-peer-key": CLIENT_PEER_API_KEY,
      },
      body: JSON.stringify({
        outcome,
        note:
          outcome === "approved"
            ? "Pharmacist confirmed clinical criteria are met."
            : "Pharmacist determined clinical criteria are not met based on available documentation.",
      }),
    });
    const data = await res.json();
    setResult(data);
    refreshHistory();
  }

  return (
    <main className="min-h-screen bg-[#F7F9FC] text-[#26364D]">
      <div className="bg-[#3B4D69] text-white px-6 md:px-10 py-6">
        <div className="max-w-5xl mx-auto space-y-1">
          <p className="flex items-center gap-2 text-sm uppercase tracking-wide text-[#F8C92B] font-bold">
            <span className="inline-block w-4 h-[3px] bg-[#F8C92B]" />
            Agadia Hub Services - Prototype
          </p>
          <h1 className="text-2xl md:text-3xl font-bold">Provider Prior Authorization Workspace</h1>
          <p className="text-[#C6D0DE] text-sm max-w-2xl">
            I built this SMART on FHIR app for real-time specialty drug prior authorization,
            aligned with the CMS-0057-F Prior Authorization API (Da Vinci PAS) and Coverage
            Requirements Discovery (CRD).
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto space-y-8 p-6 md:p-10">
        <section className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-1 bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-[#26364D]">Patient Context</h2>
            {loadingPatient ? (
              <p className="text-[#5B6B84] text-sm">Loading patient…</p>
            ) : (
              <div className="text-sm space-y-1 text-[#3B4D69]">
                <p><span className="text-[#8494AC]">Name:</span> {patient?.name}</p>
                <p><span className="text-[#8494AC]">DOB:</span> {patient?.birthDate || "N/A"}</p>
                <p><span className="text-[#8494AC]">Gender:</span> {patient?.gender || "N/A"}</p>
                <p><span className="text-[#8494AC]">Patient ID:</span> {patient?.id}</p>
              </div>
            )}
            {patientError && (
              <p className="text-xs text-[#B07600]">
                Live SMART fetch unavailable ({patientError}) - showing demo patient instead.
              </p>
            )}
            {!session?.accessToken && (
              <a
                href="/launch"
                className="inline-block text-xs mt-2 text-[#2153A5] underline underline-offset-2"
              >
                Launch via SMART sandbox instead →
              </a>
            )}
          </div>

          <div className="md:col-span-2 bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-[#26364D]">1. Coverage Requirements Discovery (CRD)</h2>
            <p className="text-sm text-[#5B6B84]">
              I built this to simulate the CDS Hooks call an EHR fires at order time to check
              whether this order needs a PA.
            </p>
            <button
              onClick={runCrdCheck}
              className="bg-[#EDF1F6] hover:bg-[#E1E7EF] transition rounded-lg px-4 py-2 text-sm font-medium text-[#26364D]"
            >
              Run CRD Check
            </button>
            {crdChecked && (
              <div className="bg-[#FFF8E6] border border-[#F3DB92] text-[#8A6600] text-sm rounded-lg p-3 mt-2">
                {crdCard}
              </div>
            )}
          </div>
        </section>

        <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-[#26364D]">2. Documentation Templates &amp; Rules (DTR)</h2>
          <p className="text-sm text-[#5B6B84]">
            I built this as an auto-populated PA questionnaire - in production it would pull
            answers from the chart via FHIR; I made them editable here for the demo.
          </p>

          <div className="grid md:grid-cols-2 gap-4">
            <label className="text-sm space-y-1">
              <span className="text-[#5B6B84]">Item / drug requested</span>
              <input
                className="w-full bg-white border border-[#CBD5E3] rounded-lg px-3 py-2 text-[#26364D] focus:outline-none focus:ring-2 focus:ring-[#2153A5]/30 focus:border-[#2153A5]"
                value={form.itemRequested}
                onChange={(e) => setForm({ ...form, itemRequested: e.target.value })}
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="text-[#5B6B84]">NDC / CPT / HCPCS code</span>
              <input
                className="w-full bg-white border border-[#CBD5E3] rounded-lg px-3 py-2 text-[#26364D] focus:outline-none focus:ring-2 focus:ring-[#2153A5]/30 focus:border-[#2153A5]"
                value={form.ndcOrCpt}
                onChange={(e) => setForm({ ...form, ndcOrCpt: e.target.value })}
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="text-[#5B6B84]">Diagnosis code (ICD-10)</span>
              <input
                className="w-full bg-white border border-[#CBD5E3] rounded-lg px-3 py-2 text-[#26364D] focus:outline-none focus:ring-2 focus:ring-[#2153A5]/30 focus:border-[#2153A5]"
                value={form.diagnosisCode}
                onChange={(e) => setForm({ ...form, diagnosisCode: e.target.value })}
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="text-[#5B6B84]">Diagnosis description</span>
              <input
                className="w-full bg-white border border-[#CBD5E3] rounded-lg px-3 py-2 text-[#26364D] focus:outline-none focus:ring-2 focus:ring-[#2153A5]/30 focus:border-[#2153A5]"
                value={form.diagnosisText}
                onChange={(e) => setForm({ ...form, diagnosisText: e.target.value })}
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="text-[#5B6B84]">Quantity</span>
              <input
                className="w-full bg-white border border-[#CBD5E3] rounded-lg px-3 py-2 text-[#26364D] focus:outline-none focus:ring-2 focus:ring-[#2153A5]/30 focus:border-[#2153A5]"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              />
            </label>
            <label className="text-sm space-y-1">
              <span className="text-[#5B6B84]">Step therapy tried &amp; failed?</span>
              <select
                className="w-full bg-white border border-[#CBD5E3] rounded-lg px-3 py-2 text-[#26364D] focus:outline-none focus:ring-2 focus:ring-[#2153A5]/30 focus:border-[#2153A5]"
                value={form.stepTherapyTriedAndFailed}
                onChange={(e) => setForm({ ...form, stepTherapyTriedAndFailed: e.target.value })}
              >
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <label className="text-sm space-y-1">
              <span className="text-[#5B6B84]">Prior therapy documented in chart?</span>
              <select
                className="w-full bg-white border border-[#CBD5E3] rounded-lg px-3 py-2 text-[#26364D] focus:outline-none focus:ring-2 focus:ring-[#2153A5]/30 focus:border-[#2153A5]"
                value={form.priorTherapyDocumented}
                onChange={(e) => setForm({ ...form, priorTherapyDocumented: e.target.value })}
              >
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
          </div>

          <label className="text-sm space-y-1 block">
            <span className="text-[#5B6B84]">Clinical rationale</span>
            <textarea
              className="w-full bg-white border border-[#CBD5E3] rounded-lg px-3 py-2 min-h-[80px] text-[#26364D] focus:outline-none focus:ring-2 focus:ring-[#2153A5]/30 focus:border-[#2153A5]"
              value={form.clinicalRationale}
              onChange={(e) => setForm({ ...form, clinicalRationale: e.target.value })}
            />
          </label>

          <div className="pt-2">
            <h2 className="font-semibold text-[#26364D] mb-2">3. Submit Prior Authorization (PAS $submit)</h2>
            <button
              onClick={submitPriorAuth}
              disabled={submitting}
              className="bg-[#F8C92B] hover:bg-[#e0b21c] disabled:opacity-50 transition rounded-lg px-5 py-2.5 text-sm font-semibold text-[#26364D]"
            >
              {submitting ? "Submitting…" : "Submit Prior Authorization Request"}
            </button>
            {submitError && (
              <p className="text-sm text-[#B3261E] mt-2">{submitError}</p>
            )}
          </div>

          {result && (
            <div
              className={`rounded-lg p-4 mt-3 border text-sm space-y-1 ${
                result.status === "approved"
                  ? "bg-[#EAF7EE] border-[#B7E3C3] text-[#1E6B37]"
                  : result.status === "denied"
                  ? "bg-[#FCEBEA] border-[#F1B9B4] text-[#9A2A22]"
                  : "bg-[#FFF8E6] border-[#F3DB92] text-[#8A6600]"
              }`}
            >
              <p className="font-semibold uppercase tracking-wide text-xs">
                Decision: {result.status}
              </p>
              <p><span className="opacity-70">PA Reference #:</span> {result.preAuthId}</p>
              <p><span className="opacity-70">Reason:</span> {result.reason}</p>
              <p><span className="opacity-70">Disposition:</span> {result.disposition}</p>
              <div className="flex flex-wrap items-center gap-3 mt-1">
                <button
                  onClick={refreshStatus}
                  className="text-xs underline underline-offset-2"
                >
                  Refresh status ($inquire)
                </button>
                {result.status === "pended" && (
                  <>
                    <span className="text-xs opacity-70">Simulate reviewer decision:</span>
                    <button
                      onClick={() => resolvePendedCase("approved")}
                      className="text-xs bg-[#2E8B4F] hover:bg-[#257240] text-white rounded px-2 py-1"
                    >
                      Resolve → Approved
                    </button>
                    <button
                      onClick={() => resolvePendedCase("denied")}
                      className="text-xs bg-[#B3261E] hover:bg-[#95201A] text-white rounded px-2 py-1"
                    >
                      Resolve → Denied
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="bg-white border border-[#E1E7EF] shadow-sm rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-[#26364D]">Recent Prior Authorization Submissions</h2>
          {history.length === 0 ? (
            <p className="text-sm text-[#8494AC]">No submissions yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[#8494AC] border-b border-[#E1E7EF]">
                  <th className="py-1 pr-4">ID</th>
                  <th className="py-1 pr-4">Patient</th>
                  <th className="py-1 pr-4">Item</th>
                  <th className="py-1 pr-4">Status</th>
                  <th className="py-1 pr-4">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-[#EDF1F6]">
                    <td className="py-1 pr-4 font-mono text-xs text-[#3B4D69]">{h.id}</td>
                    <td className="py-1 pr-4">{h.patientName}</td>
                    <td className="py-1 pr-4">{h.itemRequested}</td>
                    <td className="py-1 pr-4 capitalize">{h.status}</td>
                    <td className="py-1 pr-4 text-[#8494AC]">
                      {new Date(h.createdAt).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </main>
  );
}
