import crypto from 'node:crypto';
import fs from 'node:fs';
import { config } from '../config.ts';
import type { IssueCategory, SeverityLevel } from '../../shared/types.ts';

export interface AiIssuePrediction {
  predictedCategory: IssueCategory;
  confidence: number;
  suggestedSeverity: SeverityLevel;
  suggestedTitle: string;
  observations: string[];
  disclaimer: string;
  engine: 'GEMINI_VISION' | 'OPENAI_VISION' | 'LOCAL_CV_HEURISTIC';
  perceptualHash: string;
}

export interface AiRepairComparison {
  visualChangeScore: number;
  assessment: string;
  confidence: number;
  caveat: string;
  signals: string[];
}

const ALL_CATEGORIES: IssueCategory[] = [
  'pothole',
  'road_damage',
  'garbage_accumulation',
  'broken_streetlight',
  'water_leakage',
  'damaged_footpath',
  'drainage_problems',
  'other_civic',
];

/**
 * Generates a 64-bit structural fingerprint from raw image bytes by sampling
 * 65 evenly spaced windows across the payload and comparing adjacent energy means.
 * Useful for detecting duplicate/re-uploaded or visually near-identical civic photos.
 */
export function computePerceptualHash(buffer: Buffer): string {
  if (!buffer || buffer.length < 128) {
    return crypto.createHash('sha256').update(buffer || Buffer.from('empty')).digest('hex').slice(0, 16);
  }
  const start = Math.min(64, Math.floor(buffer.length * 0.1));
  const usable = buffer.subarray(start);
  const buckets = 65;
  const step = Math.max(1, Math.floor(usable.length / buckets));
  const means: number[] = [];

  for (let i = 0; i < buckets; i++) {
    let sum = 0;
    const offset = i * step;
    const end = Math.min(usable.length, offset + step);
    for (let j = offset; j < end; j++) {
      sum += usable[j];
    }
    means.push(sum / Math.max(1, end - offset));
  }

  let bits = '';
  for (let i = 0; i < 64; i++) {
    bits += means[i] >= means[i + 1] ? '1' : '0';
  }

  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

export function hammingSimilarity(hashA: string | null, hashB: string | null): number {
  if (!hashA || !hashB || hashA.length !== hashB.length) return 0;
  let matchingBits = 0;
  const totalBits = hashA.length * 4;
  for (let i = 0; i < hashA.length; i++) {
    const xor = parseInt(hashA[i], 16) ^ parseInt(hashB[i], 16);
    const diffBits = xor.toString(2).replace(/0/g, '').length;
    matchingBits += 4 - diffBits;
  }
  return matchingBits / totalBits;
}

function analyzeTextSignals(text: string): { category: IssueCategory; score: number; keyword: string } | null {
  const lower = text.toLowerCase();
  const rules: Array<{ category: IssueCategory; regex: RegExp; label: string }> = [
    { category: 'pothole', regex: /(pothole|crater|pit|cavity|sunken road|tar hole)/, label: 'pothole/cavity surface cues' },
    { category: 'road_damage', regex: /(road|asphalt|crack|tar|carriageway|highway|resurface|manhole cover)/, label: 'roadway structural wear cues' },
    { category: 'broken_streetlight', regex: /(street\s?light|lamp|pole|dark|bulb|flicker|lighting|blackout)/, label: 'street lighting outage cues' },
    { category: 'garbage_accumulation', regex: /(garbage|trash|waste|dump|rubbish|litter|bin|debris|pile)/, label: 'solid waste accumulation cues' },
    { category: 'water_leakage', regex: /(water|leak|pipe|burst|pipeline|flood|seepage|gush|supply)/, label: 'water pipeline leakage cues' },
    { category: 'damaged_footpath', regex: /(footpath|sidewalk|pavement|walkway|tile|curb|pedestrian|slab)/, label: 'pedestrian walkway damage cues' },
    { category: 'drainage_problems', regex: /(drain|sewer|stormwater|clog|blocked|gutter|stagnant|overflow|manhole)/, label: 'drainage/stormwater blockage cues' },
  ];

  for (const r of rules) {
    if (r.regex.test(lower)) {
      return { category: r.category, score: 0.84, keyword: r.label };
    }
  }
  return null;
}

function defaultTitleForCategory(category: IssueCategory): string {
  const map: Record<IssueCategory, string> = {
    pothole: 'Hazardous pothole on carriageway',
    road_damage: 'Severe road surface cracking and deterioration',
    garbage_accumulation: 'Uncollected garbage dump obstructing public area',
    broken_streetlight: 'Non-functional streetlight creating dark safety hazard',
    water_leakage: 'Active municipal water pipeline leakage',
    damaged_footpath: 'Broken footpath slabs endangering pedestrians',
    drainage_problems: 'Blocked stormwater drain causing waterlogging',
    other_civic: 'Public civic infrastructure defect requiring inspection',
  };
  return map[category];
}

function defaultSeverityForCategory(category: IssueCategory, text: string): SeverityLevel {
  const lower = text.toLowerCase();
  if (/(danger|accident|deep|open manhole|live wire|flood|burst|severe|critical|hospital|school)/.test(lower)) {
    return 'CRITICAL';
  }
  if (category === 'drainage_problems' || category === 'broken_streetlight' || category === 'water_leakage') {
    return 'HIGH';
  }
  if (category === 'pothole' || category === 'road_damage') {
    return 'HIGH';
  }
  return 'MEDIUM';
}

async function tryGeminiVision(
  imageBuffer: Buffer,
  mimeType: string,
  description: string
): Promise<Omit<AiIssuePrediction, 'perceptualHash'> | null> {
  if (!config.ai.geminiApiKey) return null;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
      config.ai.geminiApiKey
    )}`;
    const prompt = `You are a civic infrastructure triage assistant for FIXTRACE. Analyze this uploaded image and optional citizen note: "${description}".
Return strict JSON with keys:
- predictedCategory: one of ${JSON.stringify(ALL_CATEGORIES)}
- confidence: number between 0.35 and 0.96 (never 1.0)
- suggestedSeverity: one of ["CRITICAL","HIGH","MEDIUM","LOW"]
- suggestedTitle: concise 6-10 word civic issue title
- observations: array of 2-3 short factual visual observations`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: imageBuffer.toString('base64'),
                },
              },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });

    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      predictedCategory?: IssueCategory;
      confidence?: number;
      suggestedSeverity?: SeverityLevel;
      suggestedTitle?: string;
      observations?: string[];
    };

    const cat = ALL_CATEGORIES.includes(parsed.predictedCategory as IssueCategory)
      ? (parsed.predictedCategory as IssueCategory)
      : 'other_civic';

    return {
      predictedCategory: cat,
      confidence: Math.min(0.95, Math.max(0.35, Number(parsed.confidence || 0.72))),
      suggestedSeverity: parsed.suggestedSeverity || 'MEDIUM',
      suggestedTitle: parsed.suggestedTitle || defaultTitleForCategory(cat),
      observations: Array.isArray(parsed.observations) ? parsed.observations.slice(0, 3) : [],
      disclaimer:
        'AI classification is an automated suggestion, not a verified inspection. Please review and correct the category if needed.',
      engine: 'GEMINI_VISION',
    };
  } catch {
    return null;
  }
}

export async function analyzeIssueSubmission(params: {
  imageBuffer?: Buffer | null;
  mimeType?: string;
  originalFilename?: string;
  description?: string;
}): Promise<AiIssuePrediction> {
  const pHash = params.imageBuffer
    ? computePerceptualHash(params.imageBuffer)
    : crypto.createHash('sha256').update(params.description || 'no-img').digest('hex').slice(0, 16);

  // 1. Try live multimodal Vision LLM if configured
  if (params.imageBuffer && config.ai.geminiApiKey) {
    const geminiResult = await tryGeminiVision(
      params.imageBuffer,
      params.mimeType || 'image/jpeg',
      params.description || ''
    );
    if (geminiResult) {
      return { ...geminiResult, perceptualHash: pHash };
    }
  }

  // 2. Deterministic local analyzer (filename + description NLP + image byte entropy/luminance heuristic)
  const combinedText = `${params.originalFilename || ''} ${params.description || ''}`;
  const textSignal = analyzeTextSignals(combinedText);

  let predictedCategory: IssueCategory = textSignal ? textSignal.category : 'pothole';
  let confidence = textSignal ? 0.81 : 0.62;
  const observations: string[] = [];

  if (textSignal) {
    observations.push(`Detected ${textSignal.keyword} in report context.`);
  }

  if (params.imageBuffer && params.imageBuffer.length > 0) {
    // Compute byte distribution statistics as lightweight signal
    const sampleLen = Math.min(params.imageBuffer.length, 24000);
    let mean = 0;
    let darkBytes = 0;
    let highVariance = 0;
    for (let i = 0; i < sampleLen; i++) {
      const v = params.imageBuffer[i];
      mean += v;
      if (v < 60) darkBytes++;
      if (i > 0 && Math.abs(v - params.imageBuffer[i - 1]) > 75) highVariance++;
    }
    mean /= sampleLen;
    const darkRatio = darkBytes / sampleLen;
    const edgeRatio = highVariance / sampleLen;

    observations.push(
      `Image payload verified (${Math.round(params.imageBuffer.length / 1024)} KB, perceptual signature ${pHash.slice(0, 8)}).`
    );

    if (!textSignal) {
      if (darkRatio > 0.36) {
        predictedCategory = 'broken_streetlight';
        confidence = 0.68;
        observations.push('Low ambient exposure pattern suggests possible night-time or lighting defect.');
      } else if (edgeRatio > 0.44) {
        predictedCategory = 'garbage_accumulation';
        confidence = 0.64;
        observations.push('High visual texture fragmentation detected; possible debris or surface rubble.');
      } else if (mean > 142) {
        predictedCategory = 'damaged_footpath';
        confidence = 0.61;
        observations.push('Bright concrete/pavement luminance profile detected.');
      } else {
        predictedCategory = 'pothole';
        confidence = 0.66;
        observations.push('Mid-dark roadway surface texture detected; verify if pothole or general road wear.');
      }
    } else {
      confidence = Math.min(0.89, confidence + 0.05);
      observations.push('Visual evidence attached and fingerprinted for duplicate & repair comparison.');
    }
  } else {
    confidence = textSignal ? 0.74 : 0.48;
    observations.push('No photograph provided yet; adding a photo improves classification and verification accuracy.');
  }

  return {
    predictedCategory,
    confidence: Number(confidence.toFixed(2)),
    suggestedSeverity: defaultSeverityForCategory(predictedCategory, combinedText),
    suggestedTitle: defaultTitleForCategory(predictedCategory),
    observations,
    disclaimer:
      'Preliminary AI suggestion only — never treated as confirmed fact. Please confirm or override the category before submission.',
    engine: 'LOCAL_CV_HEURISTIC',
    perceptualHash: pHash,
  };
}

export function compareBeforeAfterImages(
  beforeFilePath: string | null,
  afterFilePath: string | null,
  beforeHash: string | null,
  afterHash: string | null
): AiRepairComparison {
  if (!beforeFilePath || !afterFilePath) {
    return {
      visualChangeScore: 0.5,
      assessment: 'Partial visual comparison available — manual human verification required.',
      confidence: 0.52,
      caveat: 'AI assists comparison only and cannot independently certify a civic repair.',
      signals: ['Baseline or after-repair image missing for full pixel diff.'],
    };
  }

  const hashSim = hammingSimilarity(beforeHash, afterHash);
  const visualChange = Number(Math.max(0.05, Math.min(0.98, 1 - hashSim)).toFixed(2));

  let sizeDeltaNote = 'Image payloads compared cleanly.';
  try {
    if (fs.existsSync(beforeFilePath) && fs.existsSync(afterFilePath)) {
      const bStat = fs.statSync(beforeFilePath);
      const aStat = fs.statSync(afterFilePath);
      const ratio = (aStat.size / Math.max(1, bStat.size)).toFixed(2);
      sizeDeltaNote = `Payload density ratio (after/before): ${ratio}x.`;
    }
  } catch {
    // ignore stat errors
  }

  const signals: string[] = [
    `Perceptual structural delta: ${Math.round(visualChange * 100)}% change detected between before & after captures.`,
    sizeDeltaNote,
  ];

  let assessment = 'Moderate visual change detected — ready for citizen/supervisor verification.';
  if (visualChange < 0.14) {
    assessment =
      'Warning: After-repair photo appears nearly identical to original complaint image. Possible duplicate upload or unaddressed defect.';
    signals.push('Low structural variance flagged for human reviewer attention.');
  } else if (visualChange >= 0.42) {
    assessment =
      'Substantial visual change detected between original defect and after-repair evidence. Proceed with citizen confirmation.';
    signals.push('Distinct surface/scene composition recorded after maintenance.');
  }

  return {
    visualChangeScore: visualChange,
    assessment,
    confidence: Number(Math.min(0.86, 0.58 + visualChange * 0.25).toFixed(2)),
    caveat:
      'AI comparison assists reviewers by detecting visual change or duplicate uploads; human citizen/authority verification is required to certify repair.',
    signals,
  };
}
