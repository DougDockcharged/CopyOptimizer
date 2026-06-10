export interface Keyword {
  phrase: string;
  volume: number;
  used?: boolean;
  partial?: boolean;
  segmented?: boolean;
  intent?: 'high' | 'low' | 'irrelevant';
}

export interface ListingSections {
  title: string;
  bullets: string[];
  description: string;
  searchTerms: string;
  irrelevantKeywords?: Keyword[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  suggestions?: string[];
  field?: keyof ProductData;
}

export interface ProductData {
  brandName: string;
  productName: string;
  competitorAsin: string;
  primaryProblem: string;
  uniqueSolution: string;
  targetAudience?: string;
  useCase?: string;
  compatibility?: string;
  keyFeatures: string[];
  keywordList: Keyword[];
  email?: string;
}
