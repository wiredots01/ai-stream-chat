import {StreamChat} from "stream-chat";
import { env } from "./config/env";

export const serverClient = new StreamChat(env.STREAM_API_KEY, env.STREAM_API_SECRET);

