"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties
} from "react";

import SoccerDiagram from "./SoccerDiagram";

// ---------------- Types ----------------

type PracticeResult = {
  title: string;
  summary: string;
  activities: Activity[];
};

type SavedPractice = PracticeResult & {
  id: string;
  savedAt: string;
  favorite?: boolean;
  tags?: string[];
};

type TeamProfile = {
  name: string;
  level: string;
  strengths: string;
  weaknesses: string;
};

type PracticeReflection = {
  whatWorked: string;
  whatDidnt: string;
  energyLevel: string;
  mainIssue: string;
};

type DiagramPoint = {
  x: number;
  y: number;
  label?: string;
};

type DiagramArrow = {
  from: { x: number; y: number };
  to: { x: number; y: number };
  color?: string;
  dashed?: boolean;
  label?: string;
};

type DrillDiagram = {
  field?: "full" | "half" | "grid";
  title?: string;
  cones?: DiagramPoint[];
  players?: DiagramPoint[];
  balls?: DiagramPoint[];
  arrows?: DiagramArrow[];
  notes?: string[];
};

type Activity = {
  name: string;
  duration: number;
  instructions: string;
  diagram?: DrillDiagram;
};

export default function PracticeForm() {
  // ---------------- State ----------------

  const [form, setForm] = useState({
    ageGroup: "U10",
    players: 10,
    duration: 60,
    focus: "passing"
  });

  const [teamProfile, setTeamProfile] = useState<TeamProfile>({
    name: "",
    level: "",
    strengths: "",
    weaknesses: ""
  });

  const [reflection, setReflection] = useState<PracticeReflection>({
    whatWorked: "",
    whatDidnt: "",
    energyLevel: "",
    mainIssue: ""
  });

  // App Tabs
type AppTab = "plan" | "run" | "review" | "library";

const [activeTab, setActiveTab] = useState<AppTab>("plan");


  const [showReflection, setShowReflection] = useState(false);
  const [showTeamProfile, setShowTeamProfile] = useState(false);

  const [result, setResult] = useState<PracticeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState("Generate Practice");

  const [savedPractices, setSavedPractices] = useState<SavedPractice[]>([]);
  const [drillBank, setDrillBank] = useState<Activity[]>([]);

  const [coachMode, setCoachMode] = useState(false);
  const [coachActivityIndex, setCoachActivityIndex] = useState(0);

  const [editingPracticeId, setEditingPracticeId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const [isDarkMode, setIsDarkMode] = useState(false);


  // Timer + progress tracking
  const [timeLeft, setTimeLeft] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [completedActivities, setCompletedActivities] = useState<number[]>([]);

  // Auto-next + buzzer
  const [autoNextEnabled, setAutoNextEnabled] = useState(true);
  const [justFinishedActivityIndex, setJustFinishedActivityIndex] = useState<number | null>(null);
  const autoNextTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Web Audio for buzzer
  const audioContextRef = useRef<AudioContext | null>(null);

  // ---------------- Effects ----------------

  // Detect system dark mode
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const updateTheme = () => setIsDarkMode(mediaQuery.matches);

    updateTheme();

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", updateTheme);
      return () => mediaQuery.removeEventListener("change", updateTheme);
    } else {
      mediaQuery.addListener(updateTheme);
      return () => mediaQuery.removeListener(updateTheme);
    }
  }, []);

  // Load saved practices
  useEffect(() => {
    const stored = localStorage.getItem("practices");
    if (!stored) return;

    try {
      const parsed = JSON.parse(stored);

      const normalized: SavedPractice[] = Array.isArray(parsed)
        ? parsed.map((item: any, index: number) => ({
            id: item.id || `legacy-${index}-${Date.now()}`,
            title: item.title || "Untitled Practice",
            summary: item.summary || "",
            activities: Array.isArray(item.activities) ? item.activities : [],
            savedAt: item.savedAt || new Date().toISOString(),
            favorite: Boolean(item.favorite),
            tags: Array.isArray(item.tags) ? item.tags : []
          }))
        : [];

      setSavedPractices(normalized);
      localStorage.setItem("practices", JSON.stringify(normalized));
    } catch (error) {
      console.error("Could not parse saved practices:", error);
    }
  }, []);

  // Load Team Profile
  useEffect(() => {
    const storedProfile = localStorage.getItem("teamProfile");
    if (!storedProfile) return;

    try {
      const parsed = JSON.parse(storedProfile);
      setTeamProfile({
        name: parsed?.name || "",
        level: parsed?.level || "",
        strengths: parsed?.strengths || "",
        weaknesses: parsed?.weaknesses || ""
      });
    } catch (error) {
      console.error("Could not parse team profile:", error);
    }
  }, []);

  // Load Drill Bank
  useEffect(() => {
    const stored = localStorage.getItem("drillBank");
    if (!stored) return;

    try {
      setDrillBank(JSON.parse(stored));
    } catch (error) {
      console.error("Could not parse drill bank:", error);
    }
  }, []);

  // Timer tick
  useEffect(() => {
    if (!isTimerRunning) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setIsTimerRunning(false);
          setJustFinishedActivityIndex(coachActivityIndex);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isTimerRunning, coachActivityIndex]);

  // Handle buzzer + auto-next
  useEffect(() => {
    if (justFinishedActivityIndex === null || !result?.activities?.length) return;

    setCompletedActivities((prev) =>
      prev.includes(justFinishedActivityIndex)
        ? prev
        : [...prev, justFinishedActivityIndex]
    );

    playBuzzer();

    const isLast = justFinishedActivityIndex >= result.activities.length - 1;

    if (autoNextEnabled && !isLast) {
      autoNextTimeoutRef.current = setTimeout(() => {
        const nextIndex = justFinishedActivityIndex + 1;
        const nextActivity = result.activities[nextIndex];

        setCoachActivityIndex(nextIndex);
        setTimeLeft(nextActivity.duration * 60);
        setIsTimerRunning(true);
        setJustFinishedActivityIndex(null);
      }, 1200);
    } else {
      setJustFinishedActivityIndex(null);
    }

    return () => {
      if (autoNextTimeoutRef.current) {
        clearTimeout(autoNextTimeoutRef.current);
      }
    };
  }, [justFinishedActivityIndex, result, autoNextEnabled]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (autoNextTimeoutRef.current) {
        clearTimeout(autoNextTimeoutRef.current);
      }
    };
  }, []);

  // ---------------- Helpers ----------------

  const initAudio = async () => {
    if (typeof window === "undefined") return;

    if (!audioContextRef.current) {
      const AudioContextCtor =
        window.AudioContext || (window as any).webkitAudioContext;

      if (AudioContextCtor) {
        audioContextRef.current = new AudioContextCtor();
      }
    }

    if (audioContextRef.current?.state === "suspended") {
      try {
        await audioContextRef.current.resume();
      } catch (err) {
        console.error("Could not resume audio context:", err);
      }
    }
  };

  const playBuzzer = async () => {
    try {
      await initAudio();

      const ctx = audioContextRef.current;
      if (!ctx) return;

      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "square";
      osc1.frequency.setValueAtTime(880, now);
      gain1.gain.setValueAtTime(0.0001, now);
      gain1.gain.exponentialRampToValueAtTime(0.15, now + 0.01);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.25);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "square";
      osc2.frequency.setValueAtTime(660, now + 0.3);
      gain2.gain.setValueAtTime(0.0001, now + 0.3);
      gain2.gain.exponentialRampToValueAtTime(0.15, now + 0.31);
      gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.3);
      osc2.stop(now + 0.55);
    } catch (err) {
      console.error("Could not play buzzer:", err);
    }
  };

  const persistSavedPractices = (updated: SavedPractice[]) => {
    setSavedPractices(updated);
    localStorage.setItem("practices", JSON.stringify(updated));
  };

  const persistTeamProfile = (updated: TeamProfile) => {
    setTeamProfile(updated);
    localStorage.setItem("teamProfile", JSON.stringify(updated));
  };

  const saveDrillBank = (updated: Activity[]) => {
    setDrillBank(updated);
    localStorage.setItem("drillBank", JSON.stringify(updated));
  };

  const saveDrill = (activity: Activity) => {
    const exists = drillBank.some((d) => d.name === activity.name);
    if (exists) return;

    const updated = [activity, ...drillBank];
    saveDrillBank(updated);
  };

  const replaceWithDrill = (activity: Activity) => {
    callPracticeApi("variation", { activity });
  };

  const handleReflectionChange = (
    field: keyof PracticeReflection,
    value: string
  ) => {
    setReflection((prev) => ({
      ...prev,
      [field]: value
    }));
  };

  const saveReflection = () => {
    if (!result) return;

    const reflectionRecord = {
      practice: result,
      reflection,
      timestamp: new Date().toISOString()
    };

    const stored = localStorage.getItem("reflections");
    const parsed = stored ? JSON.parse(stored) : [];

    const updated = [reflectionRecord, ...parsed];
    localStorage.setItem("reflections", JSON.stringify(updated));
    setShowReflection(false);
  };

  const handleChange = (field: string, value: any) => {
    setForm((prev) => ({
      ...prev,
      [field]: value
    }));
  };

  const handleTeamProfileChange = (
    field: keyof TeamProfile,
    value: string
  ) => {
    const updated = {
      ...teamProfile,
      [field]: value
    };
    setTeamProfile(updated);
  };

  const saveTeamProfile = () => {
    persistTeamProfile(teamProfile);
    setShowTeamProfile(false);
  };

  const resetCoachSessionState = () => {
    setCoachActivityIndex(0);
    setTimeLeft(0);
    setIsTimerRunning(false);
    setCompletedActivities([]);
    setJustFinishedActivityIndex(null);

    if (autoNextTimeoutRef.current) {
      clearTimeout(autoNextTimeoutRef.current);
    }
  };

  const callPracticeApi = async (
    action:
      | "generate"
      | "regenerate"
      | "fun"
      | "simplify"
      | "variation"
      | "adjustPlayers"
      | "nextPractice",
    extra?: any
  ) => {
    setLoading(true);

    if (action === "generate") setLoadingLabel("Creating Practice...");
    if (action === "regenerate") setLoadingLabel("Regenerating...");
    if (action === "fun") setLoadingLabel("Making It More Fun...");
    if (action === "simplify") setLoadingLabel("Simplifying...");
    if (action === "variation") setLoadingLabel("Adding Variation...");
    if (action === "adjustPlayers") setLoadingLabel("Adjusting Practice...");
    if (action === "nextPractice") setLoadingLabel("Building Next Practice...");

    try {
      const res = await fetch("/api/generate-practice", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          action,
          form,
          teamProfile,
          currentPlan: result,
          extra
        })
      });

      const data = await res.json();
      setResult(data);
      resetCoachSessionState();
    } catch (err) {
      console.error("Error generating practice:", err);
      setResult({
        title: "Error",
        summary: "Something went wrong. Try again.",
        activities: []
      });
      resetCoachSessionState();
    }

    setLoading(false);
    setLoadingLabel("Generate Practice");
  };

  const buildNextPractice = () => {
    callPracticeApi("nextPractice", {
      reflection,
      lastPractice: result
    });
  };

  const savePractice = () => {
    if (!result) return;

    const newSavedPractice: SavedPractice = {
      ...result,
      id: crypto.randomUUID(),
      savedAt: new Date().toISOString(),
      favorite: false,
      tags: []
    };

    const updated = [newSavedPractice, ...savedPractices];
    persistSavedPractices(updated);
  };

  const loadPractice = (practice: SavedPractice) => {
    setResult({
      title: practice.title,
      summary: practice.summary,
      activities: practice.activities
    });
    resetCoachSessionState();
  };

  const toggleFavorite = (practiceId: string) => {
    const updated = savedPractices.map((practice) =>
      practice.id === practiceId
        ? { ...practice, favorite: !practice.favorite }
        : practice
    );
    persistSavedPractices(updated);
  };

  const addTag = (practiceId: string) => {
    const tag = prompt("Enter a tag (example: Passing, High Energy, Rainy Day)");
    if (!tag) return;

    const trimmedTag = tag.trim();
    if (!trimmedTag) return;

    const updated = savedPractices.map((practice) => {
      if (practice.id !== practiceId) return practice;

      const existingTags = practice.tags || [];
      if (existingTags.includes(trimmedTag)) return practice;

      return {
        ...practice,
        tags: [...existingTags, trimmedTag]
      };
    });

    persistSavedPractices(updated);
  };

  const deletePractice = (practiceId: string) => {
    const confirmed = confirm("Delete this saved practice?");
    if (!confirmed) return;

    const updated = savedPractices.filter((practice) => practice.id !== practiceId);
    persistSavedPractices(updated);

    if (editingPracticeId === practiceId) {
      setEditingPracticeId(null);
      setEditingTitle("");
    }
  };

  const startRenamePractice = (practice: SavedPractice) => {
    setEditingPracticeId(practice.id);
    setEditingTitle(practice.title);
  };

  const cancelRenamePractice = () => {
    setEditingPracticeId(null);
    setEditingTitle("");
  };

  const saveRenamedPractice = (practiceId: string) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      alert("Please enter a title.");
      return;
    }

    const originalPractice = savedPractices.find((p) => p.id === practiceId);

    const updated = savedPractices.map((practice) =>
      practice.id === practiceId
        ? { ...practice, title: trimmed }
        : practice
    );

    persistSavedPractices(updated);

    if (result && originalPractice && result.title === originalPractice.title) {
      const renamed = updated.find((p) => p.id === practiceId);
      if (renamed) {
        setResult({
          title: renamed.title,
          summary: renamed.summary,
          activities: renamed.activities
        });
      }
    }

    setEditingPracticeId(null);
    setEditingTitle("");
  };

  const adjustPlayers = () => {
    const newCount = prompt("Enter new number of players:");
    if (!newCount) return;

    const parsed = Number(newCount);
    if (Number.isNaN(parsed) || parsed <= 0) {
      alert("Please enter a valid number.");
      return;
    }

    callPracticeApi("adjustPlayers", { players: parsed });
  };

  const addVariation = (activity: Activity) => {
    callPracticeApi("variation", { activity });
  };

  const sortedSavedPractices = useMemo(() => {
    return [...savedPractices].sort((a, b) => {
      const favA = a.favorite ? 1 : 0;
      const favB = b.favorite ? 1 : 0;

      if (favA !== favB) return favB - favA;

      return new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime();
    });
  }, [savedPractices]);

  const currentActivity =
    result?.activities && result.activities.length > 0
      ? result.activities[Math.min(coachActivityIndex, result.activities.length - 1)]
      : null;

  const nextActivity = () => {
    if (!result?.activities?.length) return;
    setCoachActivityIndex((prev) =>
      Math.min(prev + 1, result.activities.length - 1)
    );
    setTimeLeft(0);
    setIsTimerRunning(false);
    setJustFinishedActivityIndex(null);
  };

  const previousActivity = () => {
    setCoachActivityIndex((prev) => Math.max(prev - 1, 0));
    setTimeLeft(0);
    setIsTimerRunning(false);
    setJustFinishedActivityIndex(null);
  };

  const startPractice = async () => {
    if (!result || !result.activities?.length) {
      alert("Generate or load a practice first.");
      return;
    }

    await initAudio();

    setCoachActivityIndex(0);
    setCompletedActivities([]);
    setCoachMode(true);

    const firstDurationSeconds = result.activities[0].duration * 60;
    setTimeLeft(firstDurationSeconds);
    setIsTimerRunning(true);
  };

  const closeCoachMode = () => {
    setCoachMode(false);
    setIsTimerRunning(false);
  };

  const startOrResumeTimer = async () => {
    if (!currentActivity) return;

    await initAudio();

    if (timeLeft === 0) {
      setTimeLeft(currentActivity.duration * 60);
    }
    setIsTimerRunning(true);
  };

  const pauseTimer = () => {
    setIsTimerRunning(false);
  };

  const resetTimer = () => {
    if (!currentActivity) return;

    setIsTimerRunning(false);
    setTimeLeft(currentActivity.duration * 60);
    setJustFinishedActivityIndex(null);
  };

  const markCurrentActivityComplete = () => {
    if (!completedActivities.includes(coachActivityIndex)) {
      setCompletedActivities((prev) => [...prev, coachActivityIndex]);
    }
  };

  const unmarkCurrentActivityComplete = () => {
    setCompletedActivities((prev) =>
      prev.filter((index) => index !== coachActivityIndex)
    );
  };

  const isCurrentActivityComplete = completedActivities.includes(coachActivityIndex);

  const progressPercent =
    result?.activities?.length
      ? Math.round((completedActivities.length / result.activities.length) * 100)
      : 0;

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // ---------------- Theme ----------------

  const theme = {
    pageBg: isDarkMode ? "#0f1115" : "#f7f9fc",
    pageText: isDarkMode ? "#f3f4f6" : "#111827",
    mutedText: isDarkMode ? "#c7ced8" : "#4b5563",
    cardBg: isDarkMode ? "#171a21" : "#ffffff",
    cardBorder: isDarkMode ? "#2a3140" : "#d6dbe3",
    inputBg: isDarkMode ? "#10141b" : "#ffffff",
    inputBorder: isDarkMode ? "#394355" : "#c9d1dc",
    inputText: isDarkMode ? "#f9fafb" : "#111827",
    buttonPrimary: "#1d72e8",
    buttonText: "#ffffff",
    buttonSecondaryBg: isDarkMode ? "#1c2330" : "#ffffff",
    buttonSecondaryBorder: isDarkMode ? "#3a465c" : "#c7cdd8",
    buttonSecondaryText: isDarkMode ? "#e8edf5" : "#1f2937",
    softBlueBg: isDarkMode ? "#132033" : "#eef6ff",
    softBlueBorder: isDarkMode ? "#24405f" : "#d6e9ff",
    tagBg: isDarkMode ? "#1b2a40" : "#eef6ff",
    tagBorder: isDarkMode ? "#35557d" : "#d6e9ff",
    tagText: isDarkMode ? "#dcecff" : "#1f3b63",
    dangerBg: isDarkMode ? "#2a1718" : "#fff5f5",
    dangerBorder: isDarkMode ? "#6b2e31" : "#f0c2c2",
    dangerText: isDarkMode ? "#ffd7d7" : "#7f1d1d",
    successBg: isDarkMode ? "#14301b" : "#eaf8ee",
    successBorder: isDarkMode ? "#2d6a3d" : "#b8e0c3",
    successText: isDarkMode ? "#d6ffe0" : "#176533",
    timerBg: isDarkMode ? "#11161f" : "#f7fbff",
    timerBorder: isDarkMode ? "#2a3a52" : "#cfe3ff",
    shadow: isDarkMode
      ? "0 2px 8px rgba(0,0,0,0.35)"
      : "0 2px 6px rgba(0,0,0,0.06)"
  };


const tabBarStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr 1fr 1fr",
  gap: 8,
  marginBottom: 16,
  position: "sticky",
  top: 0,
  zIndex: 20,
  backgroundColor: theme.pageBg,
  paddingTop: 8,
  paddingBottom: 8
};

const tabButtonStyle = (tab: AppTab): CSSProperties => ({
  padding: "10px 8px",
  borderRadius: 10,
  border:
    activeTab === tab
      ? `2px solid ${theme.buttonPrimary}`
      : `1px solid ${theme.buttonSecondaryBorder}`,
  backgroundColor:
    activeTab === tab ? theme.softBlueBg : theme.buttonSecondaryBg,
  color:
    activeTab === tab ? theme.pageText : theme.buttonSecondaryText,
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer"
});

  const containerStyle: CSSProperties = {
    padding: 16,
    maxWidth: 560,
    margin: "0 auto",
    fontFamily: "Arial, sans-serif",
    lineHeight: 1.45,
    color: theme.pageText,
    backgroundColor: theme.pageBg,
    paddingBottom: 80,
    minHeight: "100vh"
    
  };

  const cardStyle: CSSProperties = {
    backgroundColor: theme.cardBg,
    border: `1px solid ${theme.cardBorder}`,
    borderRadius: 14,
    padding: 16,
    boxShadow: theme.shadow
  };

  const inputStyle: CSSProperties = {
    width: "100%",
    padding: 12,
    marginTop: 6,
    marginBottom: 12,
    borderRadius: 10,
    border: `1px solid ${theme.inputBorder}`,
    fontSize: 16,
    boxSizing: "border-box",
    backgroundColor: theme.inputBg,
    color: theme.inputText,
    outline: "none"
  };

  const labelStyle: CSSProperties = {
    display: "block",
    fontSize: 14,
    fontWeight: 700,
    marginTop: 4,
    color: theme.pageText
  };

  const primaryButtonStyle: CSSProperties = {
    width: "100%",
    marginTop: 8,
    padding: 14,
    borderRadius: 10,
    border: "none",
    backgroundColor: loading ? "#7aa7e6" : theme.buttonPrimary,
    color: theme.buttonText,
    fontSize: 16,
    fontWeight: "bold",
    cursor: loading ? "not-allowed" : "pointer"
  };

  const secondaryButtonStyle: CSSProperties = {
    padding: 12,
    borderRadius: 10,
    border: `1px solid ${theme.buttonSecondaryBorder}`,
    backgroundColor: theme.buttonSecondaryBg,
    color: theme.buttonSecondaryText,
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 14
  };

  const activityCardStyle: CSSProperties = {
    backgroundColor: theme.cardBg,
    border: `1px solid ${theme.cardBorder}`,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    boxShadow: theme.shadow
  };

  const coachOverlayStyle: CSSProperties = {
    position: "fixed",
    inset: 0,
    zIndex: 9999,
    backgroundColor: isDarkMode ? "#0b0e13" : "#f3f6fb",
    color: theme.pageText,
    display: "flex",
    flexDirection: "column"
  };

  const coachHeaderStyle: CSSProperties = {
    padding: "14px 16px",
    borderBottom: `1px solid ${theme.cardBorder}`,
    backgroundColor: isDarkMode ? "#11161f" : "#ffffff",
    boxShadow: theme.shadow
  };

  const coachBodyStyle: CSSProperties = {
    flex: 1,
    overflowY: "auto",
    padding: 16,
    maxWidth: 900,
    width: "100%",
    margin: "0 auto",
    boxSizing: "border-box"
  };

  const coachCardStyle: CSSProperties = {
    backgroundColor: theme.cardBg,
    border: `1px solid ${theme.cardBorder}`,
    borderRadius: 18,
    padding: 20,
    boxShadow: theme.shadow
  };

  const coachNavButtonStyle: CSSProperties = {
    padding: "14px 16px",
    borderRadius: 12,
    border: `1px solid ${theme.buttonSecondaryBorder}`,
    backgroundColor: theme.buttonSecondaryBg,
    color: theme.buttonSecondaryText,
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 16
  };

const stickyBarStyle: CSSProperties = {
  position: "fixed",
  bottom: 0,
  left: "50%",
  transform: "translateX(-50%)",
  width: "100%",
  maxWidth: 560,
  padding: 12,
  backgroundColor: theme.cardBg,
  borderTop: `1px solid ${theme.cardBorder}`,
  display: "grid",
  gridTemplateColumns: "1fr 1fr 1fr",
  gap: 8,
  borderRadius: "12px 12px 0 0",
  zIndex: 1000
};

  // ---------------- Render ----------------

  return (
    <>
      <div style={containerStyle}>
        <div style={{ marginBottom: 16 }}>
          <h2 style={{ margin: 0, color: theme.pageText }}>⚽ Practice Planner</h2>
          <div style={tabBarStyle}>
            <button style={tabButtonStyle("plan")} onClick={() => setActiveTab("plan")}>
              📝 Plan
            </button>

            <button style={tabButtonStyle("run")} onClick={() => setActiveTab("run")}>
              ▶ Run
            </button>

            <button style={tabButtonStyle("review")} onClick={() => setActiveTab("review")}>
              📊 Review
            </button>

            <button style={tabButtonStyle("library")} onClick={() => setActiveTab("library")}>
              📚 Library
            </button>
          </div>
          <p style={{ marginTop: 6, color: theme.mutedText }}>
            Build a session in seconds
          </p>
   
        </div>
        
        {/* MAIN CONTAINER CLOSE*/}

        {/* PLAN TAB */}
        {activeTab === "plan" && (
        <>
        {/* TEAM PROFILE */}
        <div style={{ ...cardStyle, marginBottom: 20 }}>
          <button
            onClick={() => setShowTeamProfile(!showTeamProfile)}
            style={{
              ...secondaryButtonStyle,
              width: "100%",
              marginBottom: showTeamProfile ? 12 : 0
            }}
          >
            👥 {showTeamProfile ? "Hide Team Profile" : "Edit Team Profile"}
          </button>

          {showTeamProfile && (
            <>
              <label style={labelStyle}>Team Name</label>
              <input
                value={teamProfile.name}
                onChange={(e) => handleTeamProfileChange("name", e.target.value)}
                placeholder="Example: Lake Elmo U10 Blue"
                style={inputStyle}
              />

              <label style={labelStyle}>Skill Level</label>
              <input
                value={teamProfile.level}
                onChange={(e) => handleTeamProfileChange("level", e.target.value)}
                placeholder="Beginner / Intermediate / Advanced"
                style={inputStyle}
              />

              <label style={labelStyle}>Strengths</label>
              <input
                value={teamProfile.strengths}
                onChange={(e) => handleTeamProfileChange("strengths", e.target.value)}
                placeholder="Example: High energy, dribbling, enthusiasm"
                style={inputStyle}
              />

              <label style={labelStyle}>Weaknesses</label>
              <input
                value={teamProfile.weaknesses}
                onChange={(e) => handleTeamProfileChange("weaknesses", e.target.value)}
                placeholder="Example: Passing accuracy, spacing, attention span"
                style={inputStyle}
              />

              <button
                onClick={saveTeamProfile}
                style={{
                  ...secondaryButtonStyle,
                  width: "100%"
                }}
              >
                💾 Save Team Profile
              </button>
            </>
          )}

          {!showTeamProfile &&
            (teamProfile.name ||
              teamProfile.level ||
              teamProfile.strengths ||
              teamProfile.weaknesses) && (
              <div
                style={{
                  marginTop: 12,
                  color: theme.mutedText,
                  fontSize: 14,
                  lineHeight: 1.6
                }}
              >
                {teamProfile.name && (
                  <div>
                    <strong style={{ color: theme.pageText }}>Team:</strong>{" "}
                    {teamProfile.name}
                  </div>
                )}
                {teamProfile.level && (
                  <div>
                    <strong style={{ color: theme.pageText }}>Level:</strong>{" "}
                    {teamProfile.level}
                  </div>
                )}
                {teamProfile.strengths && (
                  <div>
                    <strong style={{ color: theme.pageText }}>Strengths:</strong>{" "}
                    {teamProfile.strengths}
                  </div>
                )}
                {teamProfile.weaknesses && (
                  <div>
                    <strong style={{ color: theme.pageText }}>Weaknesses:</strong>{" "}
                    {teamProfile.weaknesses}
                  </div>
                )}
              </div>
            )}
        </div>

        {/* FORM */}
        <div style={{ ...cardStyle, marginBottom: 20 }}>
          <label style={labelStyle}>Age Group</label>
          <select
            value={form.ageGroup}
            onChange={(e) => handleChange("ageGroup", e.target.value)}
            style={inputStyle}
          >
            <option value="U8">U8</option>
            <option value="U10">U10</option>
            <option value="U12">U12</option>
          </select>

          <label style={labelStyle}>Players</label>
          <input
            type="number"
            value={form.players}
            onChange={(e) => handleChange("players", Number(e.target.value))}
            style={inputStyle}
          />

          <label style={labelStyle}>Duration</label>
          <select
            value={form.duration}
            onChange={(e) => handleChange("duration", Number(e.target.value))}
            style={inputStyle}
          >
            <option value={45}>45 min</option>
            <option value={60}>60 min</option>
            <option value={75}>75 min</option>
          </select>

          <label style={labelStyle}>Focus</label>
          <select
            value={form.focus}
            onChange={(e) => handleChange("focus", e.target.value)}
            style={inputStyle}
          >
            <option value="passing">Passing</option>
            <option value="dribbling">Dribbling</option>
            <option value="shooting">Shooting</option>
          </select>

          <button
            onClick={() => callPracticeApi("generate")}
            disabled={loading}
            style={primaryButtonStyle}
          >
            {loading ? loadingLabel : "Generate Practice"}
          </button>
        </div>

      

        {/* GENERATED PRACTICE */}
        {activeTab === "plan" && result && (
          <div style={{ ...cardStyle, marginBottom: 24 }}>
            <button
              onClick={startPractice}
              style={{
                ...primaryButtonStyle,
                marginTop: 0,
                marginBottom: 12
              }}
            >
              ▶ Start Practice
            </button>

            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 16,
                fontWeight: 700,
                color: theme.pageText
              }}
            >
              <input
                type="checkbox"
                checked={autoNextEnabled}
                onChange={() => setAutoNextEnabled(!autoNextEnabled)}
              />
              Auto-Next when timer ends
            </label>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                marginBottom: 12
              }}
            >
              <button
                onClick={() => callPracticeApi("regenerate")}
                disabled={loading}
                style={secondaryButtonStyle}
              >
                🔄 Regenerate
              </button>

              <button
                onClick={() => callPracticeApi("fun")}
                disabled={loading}
                style={secondaryButtonStyle}
              >
                🎉 Make It Fun
              </button>

              <button
                onClick={() => callPracticeApi("simplify")}
                disabled={loading}
                style={secondaryButtonStyle}
              >
                🧠 Simplify
              </button>

              <button
                onClick={adjustPlayers}
                disabled={loading}
                style={secondaryButtonStyle}
              >
                👥 Adjust Players
              </button>
            </div>

            <button
              onClick={savePractice}
              style={{
                ...secondaryButtonStyle,
                width: "100%",
                marginBottom: 16
              }}
            >
              💾 Save Practice
            </button>

            <h3
              style={{
                marginTop: 0,
                marginBottom: 8,
                fontSize: 22,
                color: theme.pageText
              }}
            >
              {result.title}
            </h3>

            <p
              style={{
                marginBottom: 16,
                color: theme.mutedText,
                lineHeight: 1.6,
                fontSize: 15
              }}
            >
              {result.summary}
            </p>

            {result.activities?.map((activity, index) => (
              <div key={`activity-${index}`} style={activityCardStyle}>
                <div
                  style={{
                    fontWeight: "bold",
                    marginBottom: 6,
                    fontSize: 17,
                    color: theme.pageText
                  }}
                >
                  {activity.name}
                </div>

                <div
                  style={{
                    fontSize: 12,
                    color: theme.mutedText,
                    marginBottom: 8
                  }}
                >
                  ⏱ {activity.duration} min
                </div>

                <div
                  style={{
                    fontSize: 14,
                    lineHeight: 1.6,
                    color: theme.pageText
                  }}
                >
                  {activity.instructions}
                </div>

                <SoccerDiagram diagram={activity.diagram} />

                <button
                  onClick={() => addVariation(activity)}
                  style={{
                    marginTop: 10,
                    ...secondaryButtonStyle,
                    padding: 10
                  }}
                >
                  ➕ Add Variation
                </button>

                <button
                  onClick={() => saveDrill(activity)}
                  style={{
                    marginTop: 6,
                    ...secondaryButtonStyle,
                    padding: 10
                  }}
                >
                  ⭐ Save Drill
                </button>
              </div>
            ))}
          </div>
        )}
</>
)}
{/* END OF PLAN TAB */}
{/* RUN TAB */}
{activeTab === "run" && (
  <div style={{ ...cardStyle, marginBottom: 20 }}>
    <h3 style={{ color: theme.pageText }}>Run Practice</h3>

    {result ? (
      <>
        <button
          onClick={startPractice}
          style={{
            ...primaryButtonStyle,
            marginBottom: 12
          }}
        >
          ▶ Start Practice
        </button>

        <div style={{ color: theme.mutedText }}>
          Current plan: <strong>{result.title}</strong>
        </div>
      </>
    ) : (
      <p style={{ color: theme.mutedText }}>
        Generate or load a practice first.
      </p>
    )}
  </div>
)}
{/* REVIEW TAB */}
{activeTab === "review" && (
  <div style={{ ...cardStyle, marginBottom: 20 }}>
    <h3 style={{ color: theme.pageText }}>Review Practice</h3>

    {result ? (
      <>
        <button
          onClick={() => setShowReflection(!showReflection)}
          style={secondaryButtonStyle}
        >
          📝 {showReflection ? "Hide Reflection" : "Add Practice Reflection"}
        </button>

        {showReflection && (
          <div style={{ marginTop: 12 }}>
            <input
              placeholder="What worked well?"
              value={reflection.whatWorked}
              onChange={(e) =>
                handleReflectionChange("whatWorked", e.target.value)
              }
              style={inputStyle}
            />

            <input
              placeholder="What didn’t work?"
              value={reflection.whatDidnt}
              onChange={(e) =>
                handleReflectionChange("whatDidnt", e.target.value)
              }
              style={inputStyle}
            />

            <input
              placeholder="Energy level"
              value={reflection.energyLevel}
              onChange={(e) =>
                handleReflectionChange("energyLevel", e.target.value)
              }
              style={inputStyle}
            />

            <input
              placeholder="Main issue to improve"
              value={reflection.mainIssue}
              onChange={(e) =>
                handleReflectionChange("mainIssue", e.target.value)
              }
              style={inputStyle}
            />

            <button onClick={saveReflection} style={secondaryButtonStyle}>
              💾 Save Reflection
            </button>
          </div>
        )}

        <button
          onClick={buildNextPractice}
          style={{
            ...primaryButtonStyle,
            marginTop: 12
          }}
        >
          ➡ Build Next Practice
        </button>
      </>
    ) : (
      <p style={{ color: theme.mutedText }}>
        Generate or load a practice first to review it.
      </p>
    )}
  </div>
)}
        {/* SAVED PRACTICES */}
        {activeTab === "library" && sortedSavedPractices.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <h3 style={{ marginBottom: 12, color: theme.pageText }}>
              Saved Practices
            </h3>

            {sortedSavedPractices.map((practice) => (
              <div
                key={practice.id}
                style={{
                  border: `1px solid ${theme.cardBorder}`,
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 12,
                  backgroundColor: theme.cardBg,
                  boxShadow: theme.shadow
                }}
              >
                {editingPracticeId === practice.id ? (
                  <>
                    <input
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      style={{
                        ...inputStyle,
                        marginBottom: 10
                      }}
                    />

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 8
                      }}
                    >
                      <button
                        onClick={() => saveRenamedPractice(practice.id)}
                        style={{
                          ...secondaryButtonStyle,
                          backgroundColor: theme.softBlueBg,
                          border: `1px solid ${theme.softBlueBorder}`
                        }}
                      >
                        ✅ Save Name
                      </button>

                      <button
                        onClick={cancelRenamePractice}
                        style={secondaryButtonStyle}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 12
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontWeight: "bold",
                            marginBottom: 4,
                            color: theme.pageText
                          }}
                        >
                          {practice.favorite ? "⭐ " : ""}
                          {practice.title}
                        </div>

                        <div
                          style={{
                            fontSize: 12,
                            color: theme.mutedText,
                            marginBottom: 8
                          }}
                        >
                          Saved: {new Date(practice.savedAt).toLocaleString()}
                        </div>

                        {practice.tags && practice.tags.length > 0 && (
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 6,
                              marginBottom: 10
                            }}
                          >
                            {practice.tags.map((tag, tagIndex) => (
                              <span
                                key={`${practice.id}-tag-${tagIndex}`}
                                style={{
                                  fontSize: 12,
                                  backgroundColor: theme.tagBg,
                                  border: `1px solid ${theme.tagBorder}`,
                                  color: theme.tagText,
                                  borderRadius: 20,
                                  padding: "2px 8px"
                                }}
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 8
                      }}
                    >
                      <button
                        onClick={() => loadPractice(practice)}
                        style={secondaryButtonStyle}
                      >
                        Load
                      </button>

                      <button
                        onClick={() => toggleFavorite(practice.id)}
                        style={secondaryButtonStyle}
                      >
                        {practice.favorite ? "Unfavorite" : "Favorite"}
                      </button>

                      <button
                        onClick={() => addTag(practice.id)}
                        style={secondaryButtonStyle}
                      >
                        Add Tag
                      </button>

                      <button
                        onClick={() => startRenamePractice(practice)}
                        style={secondaryButtonStyle}
                      >
                        Rename
                      </button>

                      <button
                        onClick={() => deletePractice(practice.id)}
                        style={{
                          ...secondaryButtonStyle,
                          gridColumn: "1 / span 2",
                          border: `1px solid ${theme.dangerBorder}`,
                          backgroundColor: theme.dangerBg,
                          color: theme.dangerText
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
{/* END OF REVIEW TAB */}

        {/* DRILL BANK */}
        {activeTab === "library" && drillBank.length > 0 && (
          <div style={{ marginTop: 20 }}>
            <h3 style={{ color: theme.pageText }}>📚 Drill Bank</h3>

            {drillBank.map((drill, index) => (
              <div key={index} style={activityCardStyle}>
                <strong>{drill.name}</strong>

                <div style={{ fontSize: 12, marginBottom: 6, color: theme.mutedText }}>
                  ⏱ {drill.duration} min
                </div>

                <div style={{ color: theme.pageText }}>{drill.instructions}</div>

                <button
                  onClick={() => replaceWithDrill(drill)}
                  style={{ marginTop: 8, ...secondaryButtonStyle }}
                >
                  🔁 Use This Drill
                </button>
              </div>
            ))}
          </div>
        )}
            {/* STICKY ACTION BAR */}
{result && (
  <div style={stickyBarStyle}>
    <button
      onClick={startPractice}
      style={primaryButtonStyle}
    >
      ▶ Start
    </button>

    <button
      onClick={savePractice}
      style={secondaryButtonStyle}
    >
      💾 Save
    </button>

    <button
      onClick={() => callPracticeApi("regenerate")}
      style={secondaryButtonStyle}
    >
      🔄 Retry
    </button>
  </div>
)}
      </div>

      {/* FULL-SCREEN COACH VIEW */}
      {coachMode && (
        <div style={coachOverlayStyle}>
          <div style={coachHeaderStyle}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12
              }}
            >
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: 12,
                    color: theme.mutedText,
                    marginBottom: 4,
                    fontWeight: 700,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase"
                  }}
                >
                  Coach View
                </div>

                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 800,
                    color: theme.pageText,
                    lineHeight: 1.2
                  }}
                >
                  {result?.title || "No practice loaded"}
                </div>

                {result?.activities?.length ? (
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 14,
                      color: theme.mutedText
                    }}
                  >
                    Activity {coachActivityIndex + 1} of {result.activities.length}
                  </div>
                ) : null}
              </div>

              <button
                onClick={closeCoachMode}
                style={{
                  ...secondaryButtonStyle,
                  minWidth: 100
                }}
              >
                Exit
              </button>
            </div>
          </div>

          <div style={coachBodyStyle}>
            {!result ? (
              <div style={coachCardStyle}>
                <h3 style={{ marginTop: 0, color: theme.pageText }}>
                  No practice loaded
                </h3>
                <p
                  style={{
                    color: theme.mutedText,
                    fontSize: 18,
                    lineHeight: 1.6
                  }}
                >
                  Exit Coach View, generate a practice, then reopen Coach View.
                </p>
              </div>
            ) : (
              <>
                {/* Progress */}
                <div style={{ ...coachCardStyle, marginBottom: 16 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      marginBottom: 10
                    }}
                  >
                    <div
                      style={{
                        fontSize: 18,
                        fontWeight: 700,
                        color: theme.pageText
                      }}
                    >
                      Practice Progress
                    </div>

                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        color: theme.mutedText
                      }}
                    >
                      {progressPercent}% complete
                    </div>
                  </div>

                  <div
                    style={{
                      height: 12,
                      width: "100%",
                      backgroundColor: isDarkMode ? "#253042" : "#e5ebf3",
                      borderRadius: 9999,
                      overflow: "hidden",
                      marginBottom: 16
                    }}
                  >
                    <div
                      style={{
                        width: `${progressPercent}%`,
                        height: "100%",
                        backgroundColor: "#22c55e",
                        transition: "width 0.3s ease"
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      marginBottom: 16,
                      flexWrap: "wrap"
                    }}
                  >
                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        fontWeight: 700,
                        color: theme.pageText
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={autoNextEnabled}
                        onChange={() => setAutoNextEnabled(!autoNextEnabled)}
                      />
                      Auto-Next
                    </label>

                    <div
                      style={{
                        fontSize: 13,
                        color: theme.mutedText
                      }}
                    >
                      {autoNextEnabled
                        ? "Moves to next activity automatically"
                        : "Stops when timer ends"}
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8
                    }}
                  >
                    {result.activities.map((activity, index) => {
                      const complete = completedActivities.includes(index);
                      const active = index === coachActivityIndex;

                      return (
                        <button
                          key={`progress-chip-${index}`}
                          onClick={() => {
                            setCoachActivityIndex(index);
                            setTimeLeft(0);
                            setIsTimerRunning(false);
                            setJustFinishedActivityIndex(null);
                          }}
                          style={{
                            borderRadius: 9999,
                            padding: "8px 12px",
                            border: active
                              ? "2px solid #1d72e8"
                              : complete
                              ? `1px solid ${theme.successBorder}`
                              : `1px solid ${theme.buttonSecondaryBorder}`,
                            backgroundColor: active
                              ? "#1d72e8"
                              : complete
                              ? theme.successBg
                              : theme.buttonSecondaryBg,
                            color: active
                              ? "#ffffff"
                              : complete
                              ? theme.successText
                              : theme.buttonSecondaryText,
                            cursor: "pointer",
                            fontWeight: 700,
                            fontSize: 13
                          }}
                        >
                          {complete ? "✅ " : ""}
                          {index + 1}. {activity.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Current Activity */}
                {currentActivity ? (
                  <div style={coachCardStyle}>
                    <div
                      style={{
                        fontSize: 14,
                        color: theme.mutedText,
                        marginBottom: 8,
                        fontWeight: 700,
                        letterSpacing: "0.04em",
                        textTransform: "uppercase"
                      }}
                    >
                      Current Activity
                    </div>

                    <div
                      style={{
                        fontSize: 34,
                        fontWeight: 800,
                        lineHeight: 1.15,
                        marginBottom: 10,
                        color: theme.pageText
                      }}
                    >
                      {currentActivity?.name}
                    </div>

                    <div
                      style={{
                        fontSize: 18,
                        color: theme.mutedText,
                        marginBottom: 18,
                        fontWeight: 700
                      }}
                    >
                      ⏱ {currentActivity?.duration} min
                    </div>

                    <div
                      style={{
                        fontSize: 24,
                        lineHeight: 1.65,
                        color: theme.pageText,
                        marginBottom: 24
                      }}
                    >
                      {currentActivity?.instructions}
                    </div>

                    {/* Timer */}
                    <div
                      style={{
                        backgroundColor: theme.timerBg,
                        border: `1px solid ${theme.timerBorder}`,
                        borderRadius: 16,
                        padding: 16,
                        marginBottom: 16
                      }}
                    >
                      <div
                        style={{
                          fontSize: 14,
                          color: theme.mutedText,
                          marginBottom: 8,
                          fontWeight: 700,
                          letterSpacing: "0.04em",
                          textTransform: "uppercase"
                        }}
                      >
                        Activity Timer
                      </div>

                      <div
                        style={{
                          fontSize: 44,
                          fontWeight: 800,
                          lineHeight: 1,
                          marginBottom: 8,
                          color: theme.pageText
                        }}
                      >
                        {formatTime(timeLeft)}
                      </div>

                      <div
                        style={{
                          fontSize: 13,
                          color: theme.mutedText,
                          marginBottom: 16
                        }}
                      >
                        {autoNextEnabled
                          ? "Buzzer + auto-next enabled"
                          : "Buzzer enabled, auto-next disabled"}
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr 1fr",
                          gap: 10
                        }}
                      >
                        <button
                          onClick={startOrResumeTimer}
                          style={coachNavButtonStyle}
                        >
                          ▶ Start
                        </button>

                        <button
                          onClick={pauseTimer}
                          style={coachNavButtonStyle}
                        >
                          ⏸ Pause
                        </button>

                        <button
                          onClick={resetTimer}
                          style={coachNavButtonStyle}
                        >
                          🔄 Reset
                        </button>
                      </div>
                    </div>

                  {/* Completion + AI tweak */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 10,
                        marginBottom: 16
                      }}
                    >
                      {!isCurrentActivityComplete ? (
                        <button
                          onClick={markCurrentActivityComplete}
                          style={{
                            ...coachNavButtonStyle,
                            backgroundColor: theme.successBg,
                            border: `1px solid ${theme.successBorder}`,
                            color: theme.successText
                          }}
                        >
                          ✅ Mark Complete
                        </button>
                      ) : (
                        <button
                          onClick={unmarkCurrentActivityComplete}
                          style={coachNavButtonStyle}
                        >
                          ↩ Undo Complete
                        </button>
                      )}

                      <button
                        onClick={() => addVariation(currentActivity)}
                        style={coachNavButtonStyle}
                      >
                        ➕ Variation
                      </button>
                    </div>

                    {/* Navigation */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 10
                      }}
                    >
                      <button
                        onClick={previousActivity}
                        disabled={coachActivityIndex === 0}
                        style={{
                          ...coachNavButtonStyle,
                          opacity: coachActivityIndex === 0 ? 0.5 : 1,
                          cursor:
                            coachActivityIndex === 0 ? "not-allowed" : "pointer"
                        }}
                      >
                        ← Previous
                      </button>

                      <button
                        onClick={nextActivity}
                        disabled={
                          !result.activities ||
                          coachActivityIndex >= result.activities.length - 1
                        }
                        style={{
                          ...coachNavButtonStyle,
                          opacity:
                            !result.activities ||
                            coachActivityIndex >= result.activities.length - 1
                              ? 0.5
                              : 1,
                          cursor:
                            !result.activities ||
                            coachActivityIndex >= result.activities.length - 1
                              ? "not-allowed"
                              : "pointer"
                        }}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={coachCardStyle}>
                    <h3 style={{ marginTop: 0, color: theme.pageText }}>
                      No activities found
                    </h3>
                    <p
                      style={{
                        color: theme.mutedText,
                        fontSize: 18,
                        lineHeight: 1.6
                      }}
                    >
                      This practice does not contain any activities yet.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}