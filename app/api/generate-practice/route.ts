type DiagramPoint = {
  x: number;
  y: number;
};

type DiagramArrow = {
  from: { x: number; y: number };
  to: { x: number; y: number };
};

type DrillDiagram = {
  field?: "full" | "half" | "grid";
  cones?: DiagramPoint[];
  players?: DiagramPoint[];
  arrows?: DiagramArrow[];
};

type Activity = {
  name: string;
  duration: number;
  instructions: string;
  diagram?: DrillDiagram;
};

type PracticePlan = {
  title: string;
  summary: string;
  activities: Activity[];
};

type TeamProfile = {
  name?: string;
  level?: string;
  strengths?: string;
  weaknesses?: string;
};

// ---------------- JSON HELPERS ----------------

function extractJson(text: string) {
  const cleaned = text
    .replace(/```json/g, "")
    .replace(/```/g, "")
    .trim();

  // 1) direct parse
  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) {
      return parsed[0];
    }
    return parsed;
  } catch {}

  // 2) attempt recovery around first/last braces
  try {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");

    if (firstBrace !== -1 && lastBrace !== -1) {
      let possibleJson = cleaned.slice(firstBrace, lastBrace + 1);

      possibleJson = possibleJson
        .replace(/,\s*}/g, "}")
        .replace(/,\s*]/g, "]");

      return JSON.parse(possibleJson);
    }
  } catch (err) {
    console.error("Recovery parse failed:", err);
  }

  // 3) attempt recovery if the model returned an array of objects
  try {
    const firstBracket = cleaned.indexOf("[");
    const lastBracket = cleaned.lastIndexOf("]");

    if (firstBracket !== -1 && lastBracket !== -1) {
      let possibleJson = cleaned.slice(firstBracket, lastBracket + 1);

      possibleJson = possibleJson
        .replace(/,\s*}/g, "}")
        .replace(/,\s*]/g, "]");

      const parsed = JSON.parse(possibleJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed[0];
      }
    }
  } catch (err) {
    console.error("Array recovery parse failed:", err);
  }

  throw new Error("Could not parse JSON from model response.");
}

function normalizeDiagram(rawDiagram: any): DrillDiagram | undefined {
  if (!rawDiagram || typeof rawDiagram !== "object") return undefined;

  const normalizePoints = (points: any): DiagramPoint[] =>
    Array.isArray(points)
      ? points
          .map((p: any) => ({
            x: typeof p?.x === "number" ? p.x : Number(p?.x),
            y: typeof p?.y === "number" ? p.y : Number(p?.y)
          }))
          .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
      : [];

  const normalizeArrows = (arrows: any): DiagramArrow[] =>
    Array.isArray(arrows)
      ? arrows
          .map((a: any) => ({
            from: {
              x:
                typeof a?.from?.x === "number"
                  ? a.from.x
                  : Number(a?.from?.x),
              y:
                typeof a?.from?.y === "number"
                  ? a.from.y
                  : Number(a?.from?.y)
            },
            to: {
              x: typeof a?.to?.x === "number" ? a.to.x : Number(a?.to?.x),
              y: typeof a?.to?.y === "number" ? a.to.y : Number(a?.to?.y)
            }
          }))
          .filter(
            (a) =>
              Number.isFinite(a.from.x) &&
              Number.isFinite(a.from.y) &&
              Number.isFinite(a.to.x) &&
              Number.isFinite(a.to.y)
          )
      : [];

  const field =
    rawDiagram.field === "full" ||
    rawDiagram.field === "half" ||
    rawDiagram.field === "grid"
      ? rawDiagram.field
      : "grid";

  return {
    field,
    cones: normalizePoints(rawDiagram.cones),
    players: normalizePoints(rawDiagram.players),
    arrows: normalizeArrows(rawDiagram.arrows)
  };
}

function normalizePlan(raw: any): PracticePlan {
  return {
    title: typeof raw?.title === "string" ? raw.title : "Untitled Practice",
    summary: typeof raw?.summary === "string" ? raw.summary : "",
    activities: Array.isArray(raw?.activities)
      ? raw.activities.map((activity: any) => ({
          name:
            typeof activity?.name === "string"
              ? activity.name
              : "Unnamed Activity",
          duration:
            typeof activity?.duration === "number"
              ? activity.duration
              : Number(activity?.duration) || 10,
          instructions:
            typeof activity?.instructions === "string"
              ? activity.instructions
              : "",
          diagram: normalizeDiagram(activity?.diagram)
        }))
      : []
  };
}

function jsonShapeInstructions() {
  return `
Return ONLY valid JSON. No text before or after.

Use this exact shape:
{
  "title": "string",
  "summary": "string",
  "activities": [
    {
      "name": "string",
      "duration": number,
      "instructions": "string",
      "diagram": {
        "field": "full | half | grid",
        "cones": [
          { "x": number, "y": number }
        ],
        "players": [
          { "x": number, "y": number }
        ],
        "arrows": [
          {
            "from": { "x": number, "y": number },
            "to": { "x": number, "y": number }
          }
        ]
      }
    }
  ]
}

Diagram rules:
- Use x values from 0 to 100
- Use y values from 0 to 60
- Keep diagrams simple
- Prefer top-down soccer drill layouts
- If unsure, omit the diagram field entirely

CRITICAL JSON RULES:
- Output MUST be valid JSON
- No trailing commas
- No comments
- No extra text outside JSON
- Do not include optional fields not listed above
- Ensure all arrays and objects are properly closed
`;
}

// ---------------- TEAM PROFILE ----------------

function teamProfileSection(teamProfile: TeamProfile) {
  return `
Team context (VERY IMPORTANT — tailor the session to this team):

- Team name: ${teamProfile?.name || "Unknown"}
- Skill level: ${teamProfile?.level || "Unknown"}
- Strengths: ${teamProfile?.strengths || "None provided"}
- Weaknesses: ${teamProfile?.weaknesses || "None provided"}

Guidance:
- Adapt drills to match the team's level
- Reinforce strengths when possible
- Prioritize improving weaknesses
- Keep instructions realistic and usable for this specific team
`;
}

// ---------------- MAIN ROUTE ----------------

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const action = body.action || "generate";
    const form = body.form || {};
    const teamProfile: TeamProfile = body.teamProfile || {};
    const currentPlan = body.currentPlan;
    const extra = body.extra || {};

    const endpoint = process.env.AZURE_OPENAI_ENDPOINT;
    const apiKey = process.env.AZURE_OPENAI_API_KEY;
    const deployment = process.env.AZURE_OPENAI_DEPLOYMENT;
    const apiVersion = process.env.AZURE_OPENAI_API_VERSION;

    if (!endpoint || !apiKey || !deployment || !apiVersion) {
      return Response.json(
        {
          title: "Configuration Error",
          summary:
            "Missing Azure OpenAI environment variables. Check your .env.local file.",
          activities: []
        },
        { status: 500 }
      );
    }

    let userPrompt = "";

    if (action === "generate" || action === "regenerate") {
      userPrompt = `
${jsonShapeInstructions()}

${teamProfileSection(teamProfile)}

Create a youth soccer practice plan using these inputs:
- Age group: ${form.ageGroup}
- Players: ${form.players}
- Duration: ${form.duration}
- Focus: ${form.focus}

Rules:
- Exactly 3 activities
- Keep players active
- Avoid long lines
- Make it practical and fun
- Keep instructions clear and coach-friendly
- Make the practice feel fresh, not generic
`;
    }

    if (action === "fun") {
      userPrompt = `
${jsonShapeInstructions()}

${teamProfileSection(teamProfile)}

Take this existing youth soccer practice plan and make it MORE FUN.

Keep the same age group and overall focus, but:
- add competition
- use game-like elements
- keep players moving
- make it more engaging for kids
- preserve exactly 3 activities

Current plan:
${JSON.stringify(currentPlan, null, 2)}
`;
    }

    if (action === "simplify") {
      userPrompt = `
${jsonShapeInstructions()}

${teamProfileSection(teamProfile)}

Take this existing youth soccer practice plan and SIMPLIFY it.

Keep the same overall focus, but:
- use easier instructions
- reduce complexity
- make it easier for younger or beginner players
- keep it fun and active
- preserve exactly 3 activities

Current plan:
${JSON.stringify(currentPlan, null, 2)}
`;
    }

    if (action === "variation") {
      userPrompt = `
${jsonShapeInstructions()}

${teamProfileSection(teamProfile)}

Take this existing youth soccer practice plan and create a VARIATION of ONE activity.

Goals:
- keep the same overall theme
- preserve the full practice plan format
- keep exactly 3 activities
- replace or modify the selected activity with a fresh variation
- make the variation realistic for youth soccer coaches
- make the variation appropriate for this team

Selected activity to vary:
${JSON.stringify(extra.activity, null, 2)}

Current full plan:
${JSON.stringify(currentPlan, null, 2)}
`;
    }

    if (action === "adjustPlayers") {
      userPrompt = `
${jsonShapeInstructions()}

${teamProfileSection(teamProfile)}

Take this existing youth soccer practice plan and ADJUST it for a new player count.

New player count: ${extra.players}

Goals:
- keep the same focus and overall structure
- keep exactly 3 activities
- modify drill organization so it works well for the new number of players
- avoid long lines
- make it practical and realistic
- keep it appropriate for this team

Current full plan:
${JSON.stringify(currentPlan, null, 2)}
`;
    }

    if (action === "nextPractice") {
      userPrompt = `
${jsonShapeInstructions()}

${teamProfileSection(teamProfile)}

Build the NEXT practice for this team.

Use:
- the previous practice
- the coach reflection

Reflection:
${JSON.stringify(extra.reflection, null, 2)}

Previous practice:
${JSON.stringify(extra.lastPractice, null, 2)}

Goals:
- address the main issue identified in reflection
- build on what worked well
- create progression from the previous session
- do NOT just repeat the same practice
- keep exactly 3 activities
- keep it age-appropriate, practical, and coach-friendly
`;
    }

    if (!userPrompt) {
      return Response.json(
        {
          title: "Unsupported Action",
          summary: `The action "${action}" is not supported.`,
          activities: []
        },
        { status: 400 }
      );
    }

    const url = `${endpoint}/openai/deployments/${deployment}/chat/completions?api-version=${apiVersion}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey
      },
      body: JSON.stringify({
        messages: [
          {
            role: "system",
            content:
              "You are an expert youth soccer coach. Return strict valid JSON only. If diagram structure is uncertain, omit the diagram field."
          },
          {
            role: "user",
            content: userPrompt
          }
        ],
        temperature: action === "regenerate" ? 0.5 : 0.3,
        max_tokens: 1600
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.log("ERROR FULL RESPONSE:", data);

      return Response.json(
        {
          title: "Error",
          summary: data?.error?.message || "Request failed",
          activities: []
        },
        { status: response.status }
      );
    }

    const raw = data?.choices?.[0]?.message?.content || "";
    console.log("RAW MODEL OUTPUT:", raw);

    try {
      const parsed = extractJson(raw);
      const normalized = normalizePlan(parsed);
      return Response.json(normalized);
    } catch (parseError) {
      console.log("RAW MODEL RESPONSE:", raw);

      return Response.json({
        title: "Formatting Issue",
        summary:
          "The model returned a response that could not be parsed as valid JSON. Try Generate again or simplify the diagram requirements.",
        activities: []
      });
    }
  } catch (error: any) {
    console.error("Route error:", error);

    return Response.json(
      {
        title: "Error",
        summary: error?.message || "Unknown error",
        activities: []
      },
      { status: 500 }
    );
  }
}