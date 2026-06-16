"use client";

import PracticeForm from "../components/PracticeForm";

export default function Home() {
  return (
    <main style={{ padding: 20 }}>
      <h1>⚽ Soccer Practice Planner</h1>
      <p>Your AI Powered Coaching System</p>

      <PracticeForm />
    </main>
  );
}