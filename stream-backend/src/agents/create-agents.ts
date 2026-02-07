import { StreamChat } from "stream-chat";
import {  serverClient } from "../server-client";
import { OpenAIAgent } from "./openai/openai-agent";
import { AgentPlatform, AIAgent } from "./types";
import { env } from "../config/env";
import { RedisAgentStore } from "@/store/redis-agent-store";
import { logger } from "@/utils/logger";

export const createAgent = async (
  user_id: string,
  platform: AgentPlatform,
  channel_type: string,
  channel_id: string,
  agentStore: RedisAgentStore
): Promise<AIAgent> => {
  logger.info("Creating agent", { userId: user_id, platform, channelId: channel_id });

  const token = serverClient.createToken(user_id);
  // This is the client for the AI bot user
  const chatClient = new StreamChat(env.STREAM_API_KEY, undefined, {
    allowServerSideConnect: true,
  });

  await chatClient.connectUser({ id: user_id }, token);
  const channel = chatClient.channel(channel_type, channel_id);
  await channel.watch();

  switch (platform) {
    case AgentPlatform.WRITING_ASSISTANT:
    case AgentPlatform.OPENAI:
      return new OpenAIAgent(chatClient, channel, agentStore);
    default:
      throw new Error(`Unsupported agent platform: ${platform}`);
  }
};
