import type {Channel, StreamChat, User} from "stream-chat";


export interface AIAgent {
  user: User;
  channel: Channel;
  streamChat: StreamChat;
  getLastInteraction: () => number;
  init: () => Promise<void>;
  disconnect: () => Promise<void>;

}

export enum AgentPlatform {
  OPENAI='openai',
  WRITING_ASSISTANT='writing_assistant',
}

export interface WritingMessage {
  custom?: {
    suggestions?: string[];
    writingTasks?: string;
    messageType?: "user_input" | "ai_response" | "system_message";
  }
}
