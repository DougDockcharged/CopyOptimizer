import Anthropic from "@anthropic-ai/sdk";
import { ProductData, ListingSections, ChatMessage } from "../types";

export interface PhotoExtraction {
  productName: string;
  primaryProblem: string;
  uniqueSolution: string;
  targetAudience: string;
  useCase: string;
  compatibility: string;
  keyFeatures: string[];
}

async function fileToBase64(file: File): Promise<{ media_type: string; data: string }> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  const data = btoa(binary);
  const media_type = file.type || "image/jpeg";
  return { media_type, data };
}

export async function extractFromPhoto(file: File): Promise<PhotoExtraction> {
  const anthropic = getAnthropic();
  const img = await fileToBase64(file);

  const prompt = `You are reading a product photo for an Amazon listing. Return ONLY a JSON object with these exact keys (all strings except keyFeatures which is an array of 2-4 strings):

{
  "productName": "A descriptive product name like 'Ergonomic Wireless Keyboard with Wrist Rest' — what an Amazon shopper would search for. NOT just 'keyboard'.",
  "primaryProblem": "The #1 customer frustration this product solves. One sentence.",
  "uniqueSolution": "How this product solves that problem better than alternatives. One sentence.",
  "targetAudience": "Who buys this. Specific (e.g., 'Remote developers and writers who type 6+ hours daily'), not generic ('everyone').",
  "useCase": "Where/when it's used most. One sentence.",
  "compatibility": "Sizes, OS support, requirements visible or implied. One sentence. Empty string if not inferable.",
  "keyFeatures": ["2-4 short concrete features visible or implied from the photo"]
}

If the photo is unclear or not a product, return all empty strings and an empty keyFeatures array — the user will fall back to chat.

Rules:
- Infer reasonably. If you can see it's a keyboard, you can infer typing-related problems and remote/office audience even if not stated.
- Do NOT invent brand names — the user provides those separately.
- No markdown, no preamble, no \`\`\`json fences. Just the raw JSON object.`;

  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: img.media_type as any, data: img.data } },
          { type: "text", text: prompt },
        ],
      },
    ],
  });

  const content = response.content[0];
  if (content.type !== "text") throw new Error("Unexpected response type");
  const parsed = parseJSONSafe(content.text);
  return {
    productName: String(parsed.productName || ""),
    primaryProblem: String(parsed.primaryProblem || ""),
    uniqueSolution: String(parsed.uniqueSolution || ""),
    targetAudience: String(parsed.targetAudience || ""),
    useCase: String(parsed.useCase || ""),
    compatibility: String(parsed.compatibility || ""),
    keyFeatures: Array.isArray(parsed.keyFeatures) ? parsed.keyFeatures.map(String).filter(Boolean) : [],
  };
}

const getAnthropic = () => {
  const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("VITE_ANTHROPIC_API_KEY is not set. Please add it to your environment variables.");
  }
  return new Anthropic({
    apiKey,
    // Note: Anthropic SDK needs dangerousAllowBrowser if used in client
    dangerouslyAllowBrowser: true 
  });
};

function parseJSONSafe(text: string) {
  let cleanText = text.replace(/```[a-zA-Z]*\n/g, '').replace(/```/g, '').trim();
  cleanText = cleanText.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  
  try {
    return JSON.parse(cleanText);
  } catch (e) {
    const startIndex = cleanText.indexOf('{');
    const endIndex = cleanText.lastIndexOf('}');
    if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
      try {
        return JSON.parse(cleanText.substring(startIndex, endIndex + 1));
      } catch (err) {
        // Fallback for arrays
        const startArr = cleanText.indexOf('[');
        const endArr = cleanText.lastIndexOf(']');
        if (startArr !== -1 && endArr !== -1 && endArr > startArr) {
           try {
             return JSON.parse(cleanText.substring(startArr, endArr + 1));
           } catch {
             throw new Error("Failed to parse AI response: " + text);
           }
        }
        throw new Error("Failed to parse AI response: " + text);
      }
    }
    throw new Error("Failed to parse AI response: " + text);
  }
}

export async function getConciergeStep(data: ProductData): Promise<ChatMessage> {
  const anthropic = getAnthropic();
  
  const prompt = `
Role: Amazon Listing Concierge. 
Task: Expertly guide the user through setting up an Amazon listing.

CURRENT PROGRESS:
- Brand Name: ${data.brandName === 'NONE_SKIPPED' ? "Skipped" : (data.brandName || "Missing")}
- Product Name: ${data.productName || "Missing"}
- Competitor ASIN: ${data.competitorAsin || "Missing"}
- Problem: ${data.primaryProblem || "Missing"}
- Solution: ${data.uniqueSolution || "Missing"}
- Target Audience: ${data.targetAudience || "Missing"}
- Use Case: ${data.useCase || "Missing"}
- Compatibility/Limitations: ${data.compatibility || "Missing"}
- Features: ${data.keyFeatures?.length ? data.keyFeatures.join(", ") : "Missing"}
- Keywords: ${data.keywordList?.length ? `${data.keywordList.length} parsed` : "No keyword data yet"}

PRIORITY RULES:
1. ASK ONLY FOR THE NEXT MISSING FIELD. NEVER ask about a field that is already filled OR marked "Skipped" — the user has already addressed it. Skip directly to the next one. No fluff, no flattery, no "great, now…" preambles.
2. A field is MISSING only if its status above is exactly "Missing". "Skipped" and any other filled value mean the user is done with that field — move on.
3. The first MISSING field in this order gets asked: brandName, productName, primaryProblem, uniqueSolution, targetAudience, useCase, compatibility, keyFeatures, competitorAsin, keywordList.
4. Brand Name: ask just for the Brand Name.
5. Product Name: ask for a descriptive name for the product.
6. Problem: "What's the #1 frustration your customers have that this product solves?"
7. Solution: "How does your product solve it better than anyone else?"
8. Target Audience: "Who is the ideal customer? Be specific (e.g., busy moms, tech hobbyists)."
9. Use Case: "Where or when is this product most commonly used?"
10. Compatibility: "Any compatibility requirements or size limits customers should know? (e.g., fits standard US outlets, only for dogs under 50lbs)"
11. Features: ask for "3 key physical features or ingredients".
12. Competitor ASIN: "Could you share the Amazon URL of your top direct competitor? Helps analyze their strategy." Provide "Skip this" as a suggestion.
13. Keywords: "Paste your keyword data (Helium10/JungleScout) or just type some search phrases customers would use, separated by commas."
14. For brandName, competitorAsin, and keywordList: provide ONE suggestion: "Skip for now" (or "Skip this" for competitor).
15. For all other fields: provide 2-3 realistic "Instant Options" the user can click to answer.
16. If every required field (brandName, productName, primaryProblem, uniqueSolution, targetAudience, useCase, compatibility, keyFeatures, keywordList) is filled or skipped, respond with a short confirmation that you're ready to generate.
17. Never ask more questions than necessary. If the user prefilled fields via the photo step, the chat may be just 1-2 questions long — that's correct.

Return ONLY a JSON object:
{
  "role": "assistant",
  "content": "Your question here",
  "suggestions": ["Choice 1", "Choice 2"],
  "field": "brandName" | "competitorAsin" | "primaryProblem" | "uniqueSolution" | "targetAudience" | "useCase" | "compatibility" | "keyFeatures" | "keywordList"
}
`;

  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 1024,
    messages: [{ role: "user", content: prompt }],
    system: "You are a No-fluff, serious and to-the-point assistant that only responds in JSON."
  });

  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error("Unexpected response type from Anthropic");
  }
  
  const text = content.text;
  try {
    return parseJSONSafe(text);
  } catch (e) {
    throw new Error("Failed to parse AI response: " + text);
  }
}

export async function generateMadeUpData(field: string, data: ProductData): Promise<{ value: any, message: string }> {
  const anthropic = getAnthropic();
  const prompt = `
You are an expert Amazon Listing Concierge. 
The user has SKIPPED providing information for the field: "${field}".
Your task is to MAKE UP highly realistic, professional data for this field based on the context of the product so far, so we don't get stuck.

CURRENT CONTEXT:
- Brand Name: ${data.brandName === 'NONE_SKIPPED' ? "Skipped" : (data.brandName || "Unknown")}
- Product Name: ${data.productName || "Unknown"}
- Competitor ASIN: ${data.competitorAsin || "Unknown"}
- Problem: ${data.primaryProblem || "Unknown"}
- Solution: ${data.uniqueSolution || "Unknown"}
- Target Audience: ${data.targetAudience || "Unknown"}
- Use Case: ${data.useCase || "Unknown"}
- Compatibility: ${data.compatibility || "Unknown"}

Instructions based on the missing field:
- If field is "brandName": invent a catchy modern brand name. (Return string)
- If field is "productName": invent a descriptive Amazon product title. (Return string)
- If field is "competitorAsin": return "None". (Return string)
- If field is "primaryProblem": make up a common customer frustration for this type of product. (Return string)
- If field is "uniqueSolution": make up a great benefit that solves the problem. (Return string)
- If field is "targetAudience": make up a likely target audience. (Return string)
- If field is "useCase": make up a likely use case. (Return string)
- If field is "compatibility": make up a common compatibility point. (Return string)
- If field is "keyFeatures": make up 3 great physical features. (Return string)
- If field is "keywordList": generate 10 highly relevant, high-volume Amazon search terms for this product with realistic search volumes. RETURN AN ARRAY OF OBJECTS in exactly this format: [{"phrase": "keyword 1", "volume": 25000}, ...]. DO NOT RETURN A STRING.

You must also return a simple and short "message" informing the user that you generated this data automatically since they skipped it.

Respond ONLY with a JSON object in this exact format:
{
  "value": "your made up string or array",
  "message": "I noticed you skipped this, so I went ahead and generated..."
}
`;

  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5",
    max_tokens: 1024,
    messages: [{ role: "user", content: prompt }],
    system: "You are a No-fluff, serious and to-the-point assistant that only responds in JSON."
  });

  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error("Unexpected response type from Anthropic");
  }

  const text = content.text;
  try {
    const res = parseJSONSafe(text);
    return res;
  } catch (e) {
    return { value: "Generated Auto", message: "I auto-filled this step to keep us moving!" };
  }
}

export async function generateAmazonListing(data: ProductData): Promise<ListingSections> {
  const anthropic = getAnthropic();
  
  const sortedKeywords = [...(data.keywordList || [])].sort((a, b) => b.volume - a.volume).slice(0, 20);
  const keywordText = sortedKeywords.map(k => `${k.phrase} (SV: ${k.volume})`).join(", ");

  const prompt = `
Role: Senior Amazon SEO Specialist & Direct-Response Copywriter.
Task: Generate a high-converting, SEO-optimized Amazon listing based strictly on the provided inputs. Balance high intent high volume keyword placement with highly readable, persuasive sales copy. 

1. INPUT DATA:
Brand Name: ${data.brandName === 'NONE_SKIPPED' ? "NONE (Do NOT include a brand name in the title)" : data.brandName}
Product Name: ${data.productName}
Competitor ASIN/URL: ${data.competitorAsin}
#1 Problem: ${data.primaryProblem}
How product solves it better: ${data.uniqueSolution}
Target Audience: ${data.targetAudience}
Use Case: ${data.useCase}
Compatibility/Limitations: ${data.compatibility}
Key Features: ${data.keyFeatures.filter(f => f).join(", ")}

KEYWORD DATA (Parsed and Sorted):
${keywordText}

2. STRATEGY & EXECUTION RULES
A. Competitor & Keyword Protocol
- KEYWORD FILTERING (CRITICAL): Strictly analyze each keyword for purchase intent and relevancy to the product.
- Classify keywords as:
  - "High Intent": Terms users search for when ready to buy exactly this product.
  - "Low Intent": Generic or broad terms.
  - "Irrelevant": Misaligned terms, accidental inclusions, or competitor brand names if they don't apply.
- ACTION: Use ONLY "High Intent" and high-performing "Low Intent" keywords in the listing.
- ACTION: Report all "Irrelevant" or extremely "Low Intent" keywords in the "irrelevantKeywords" field of the response. These will be excluded from scoring.
- If a Competitor ASIN/URL is provided (and is not "None" or placeholder), analyze their presumed weaknesses based on standard market gaps, and emphasize our "How it solves it better" data to counteract them. If it is "None", focus strictly on our own strengths.
- Prioritize exact-match phrasing for the top 5 highest-volume "High Intent" keywords. Do not sacrifice readability for keywords.
- Never include irrelevant-to-the-product keywords in the copy.

B. Title (Max 200 Characters)
- Structure: ${data.brandName === 'NONE_SKIPPED' ? "[Highest Intent Volume Keyword]" : "[Brand Name] + [Highest Intent Volume Keyword]"} + [What is the product] + [Key Feature/Ingredient] + [Model/Size/Color].
- Must read naturally to a human. Do not comma-stuff or keyword-stuff.
- Place the primary Highest Intent Volume keyword within the first 60 characters.

C. 7 Bullet Points (Max 240 Characters per Bullet)
- Structure: [ALL CAPS BENEFIT-DRIVEN HEADER] - [Feature explanation integrating secondary keywords].
- Keyword Integration: Strategically weave in relevant keywords from the word bank where they make sense naturally. Each bullet should target 2-3 unique keywords.
- Bullet 1 (The Hook): Focus entirely on the "#1 problem this solves" and your unique solution.
- Bullet 2 (The Differentiator): Focus on "How it solves it better than anyone else."
- Bullet 3, 4, & 5 (Value Propositions): Focus on utility, secondary benefits, and lifestyle integration based on the target audience and use case provided. Use provided keywords.
- Bullet 6 (The Specs): Detail the "Key physical features or ingredients". Translate these features into real-world benefits for the target audience.
- Bullet 7 (Trust/Usability): Focus on ease of use, longevity, or lifestyle impact within the context of the primary use case. Mention compatibility if relevant. Use provided keywords.

D. Product Description (Max 1800 Characters)
- Formatting: Do NOT use HTML tags. Use plain text only. Use double line breaks for paragraph spacing. Do Not exceed character limit.
- Narrative: Open by agitating the "#1 problem" for the specific target audience. Introduce the product as the ultimate solution for their use case. Include a dedicated section for "Specifications & Compatibility" using a clear, bulleted-style structure using plain text symbols (e.g., - or *) for technical specs. Close with a strong Call to Action. 
- Keyword Density: Heavily utilize the provided high-volume keywords throughout the description to maximize SEO reach. Target exactly between 1800 and 1950 characters.

E. Backend Search Terms (Max 249 Bytes)
- Provide a space-separated string of the highest-intent-volume keywords that were NOT used in the Title.
- CRITICAL: You must EXCLUDE any word that appears in the Title generated in Section B.
- FULL UTILIZATION: You MUST fill the space effectively. Try to get as close to 249 characters/bytes as possible. High-volume relevance is priority. Do NOT repeat any words from the Title.
- Strict Rules: NO commas. NO duplicate words. NO brand names. NO fluff. Use ONLY non-title keywords.

3. STRICT CONSTRAINTS
No Fluff: Eliminate unnecessary filler words.
Compliance: Do not use restricted claims.
No HTML: Absolutely no HTML tags in any field.
Try to get as as close as possible to Max character limits.
DO NOT exceed Max character limits.
Backend Search Length: Strict 249 byte limit.

RETURN FORMAT:
Return ONLY a JSON object with keys: 
{
  "title": "string",
  "bullets": ["string", "string", "string", "string", "string", "string", "string"],
  "description": "string",
  "searchTerms": "string",
  "irrelevantKeywords": [{"phrase": "word", "volume": 123, "intent": "irrelevant"}] 
}
`;

  const response = await anthropic.messages.create({
    model: "claude-opus-4-7",
    max_tokens: 4096,
    messages: [{ role: "user", content: prompt }],
    system: "You are a professional Amazon SEO Specialist that only responds in JSON."
  });

  const content = response.content[0];
  if (content.type !== 'text') {
    throw new Error("Unexpected response type from Anthropic");
  }

  const text = content.text;
  if (!text) {
    throw new Error("AI returned empty response");
  }
  return parseJSONSafe(text);
}
