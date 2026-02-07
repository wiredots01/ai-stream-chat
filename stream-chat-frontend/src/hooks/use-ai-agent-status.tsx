import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

export type AgentStatus = "disconnected" | "connecting" | "connected";

interface UseAIAgentStatusProps {
  channelId: string | null;
  backendUrl: string;
}

export const useAIAgentStatus = ({
  channelId,
  backendUrl,
}: UseAIAgentStatusProps) => {
  // Start with "disconnected" and determine status via effects
  const [status, setStatus] = useState<AgentStatus>("disconnected");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check agent status from backend
  const checkStatus = useCallback(async () => {
    if (!channelId) {
      setStatus("disconnected");
      setLoading(false);
      return;
    }
    setLoading(true);

    try {
      const response = await fetch(
        `${backendUrl}/agent-status?channel_id=${channelId}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (response.ok) {
        const data = await response.json();
        setStatus(data.status);
        setError(null);
      } else {
        setStatus("disconnected");
        setError("Failed to check agent status");
      }
    } catch (err) {
      console.error("Error checking agent status:", err);
      setStatus("disconnected");
      if ((err as Error).name !== "AbortError") {
        setError("Network error checking agent status");
      }
    } finally {
      setLoading(false);
    }
  }, [channelId, backendUrl]);

  const refreshStatus = useCallback(async () => {
    await checkStatus();
  }, [checkStatus]);

  // Connect AI agent
  const connectAgent = useCallback(async () => {
    if (!channelId || loading) return;

    setLoading(true);
    setError(null);
    setStatus("connecting"); // Optimistic update

    try {
      const response = await fetch(`${backendUrl}/start-ai-agent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          channel_id: channelId,
          channel_type: "messaging",
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error(
          `[useAIAgentStatus] Failed to start agent for ${channelId}:`,
          errorData.reason
        );
        const errorMsg = errorData.error || errorData.reason || "Failed to start AI agent";
        setError(errorMsg);
        setStatus("disconnected"); // Revert on failure
        toast.error("AI Agent Error", {
          description: errorMsg,
        });
      } else {
        toast.success("AI Agent Started", {
          description: "Your AI development assistant is now active",
        });
      }
    } catch (err) {
      console.error(
        `[useAIAgentStatus] Network error starting AI agent for ${channelId}:`,
        err
      );
      const errorMsg = (err as Error).name === "AbortError"
        ? "Request timeout - please try again"
        : "Network error starting AI agent";
      setError(errorMsg);
      setStatus("disconnected"); // Revert on failure
      toast.error("Connection Error", {
        description: errorMsg,
      });
    } finally {
      await checkStatus();
    }
  }, [channelId, backendUrl, loading, checkStatus]);

  // Disconnect AI agent
  const disconnectAgent = useCallback(async () => {
    if (!channelId || loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${backendUrl}/stop-ai-agent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          channel_id: channelId,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error(
          `[useAIAgentStatus] Failed to stop agent for ${channelId}:`,
          errorData.reason
        );
        const errorMsg = errorData.error || errorData.reason || "Failed to stop AI agent";
        setError(errorMsg);
        toast.error("Error", {
          description: errorMsg,
        });
      } else {
        setStatus("disconnected"); // Optimistic update
        toast.success("AI Agent Stopped", {
          description: "Your AI assistant has been disconnected",
        });
      }
    } catch (err) {
      console.error(
        `[useAIAgentStatus] Network error stopping AI agent for ${channelId}:`,
        err
      );
      const errorMsg = (err as Error).name === "AbortError"
        ? "Request timeout - please try again"
        : "Network error stopping AI agent";
      setError(errorMsg);
      toast.error("Connection Error", {
        description: errorMsg,
      });
    } finally {
      await checkStatus();
    }
  }, [channelId, backendUrl, loading, checkStatus]);

  // Toggle agent connection
  const toggleAgent = useCallback(async () => {
    if (status === "connected") {
      await disconnectAgent();
    } else {
      await connectAgent();
    }
  }, [status, connectAgent, disconnectAgent]);

  // Check status when channelId changes
  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  // Poll status periodically
  useEffect(() => {
    if (channelId) {
      const interval = setInterval(checkStatus, 120000); // Check every 2 minutes
      return () => clearInterval(interval);
    }
  }, [channelId, checkStatus]);

  return {
    status,
    loading,
    error,
    connectAgent,
    disconnectAgent,
    toggleAgent,
    checkStatus: refreshStatus,
    setStatus,
  };
};
