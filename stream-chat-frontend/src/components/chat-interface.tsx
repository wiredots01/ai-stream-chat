import { useAIAgentStatus } from "@/hooks/use-ai-agent-status";
import {
  Bot,
  Code2,
  FileCode,
  Menu,
  Network,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useRef, useState, useMemo, useCallback, memo } from "react";
import {
  Channel,
  MessageList,
  useAIState,
  useChannelActionContext,
  useChannelStateContext,
  useChatContext,
  Window,
} from "stream-chat-react";
import { AIAgentControl } from "./ai-agent-control";
import { ChatInput, type ChatInputProps } from "./chat-input";
import ChatMessage from "./chat-message";
import { Button } from "./ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

interface ChatInterfaceProps {
  onToggleSidebar: () => void;
  onNewChatMessage: (message: { text: string }) => Promise<void>;
  backendUrl: string;
}

const EmptyStateWithInput: React.FC<{
  onNewChatMessage: ChatInputProps["sendMessage"];
}> = ({ onNewChatMessage }) => {
  const [inputText, setInputText] = useState("");

  // Developer-focused prompts organized by category
  const writingCategories = [
    {
      id: "react",
      icon: <Code2 className="h-4 w-4" />,
      title: "React",
      prompts: [
        "Create a reusable React component with TypeScript",
        "Explain React hooks and when to use each one",
        "Build a custom hook for API data fetching",
        "Optimize React performance with useMemo and useCallback",
      ],
    },
    {
      id: "typescript",
      icon: <FileCode className="h-4 w-4" />,
      title: "TypeScript",
      prompts: [
        "Define TypeScript interfaces for my API response",
        "Explain TypeScript generics with practical examples",
        "Create type guards for runtime type checking",
        "Configure tsconfig.json for a new project",
      ],
    },
    {
      id: "devops",
      icon: <Network className="h-4 w-4" />,
      title: "DevOps",
      prompts: [
        "Write a Docker compose file for my application stack",
        "Create a CI/CD pipeline with GitHub Actions",
        "Set up Kubernetes deployment configuration",
        "Configure nginx as a reverse proxy with SSL",
      ],
    },
    {
      id: "python",
      icon: <Terminal className="h-4 w-4" />,
      title: "Python",
      prompts: [
        "Build a REST API with FastAPI and type hints",
        "Create a data processing script with pandas",
        "Write Python unit tests with pytest",
        "Implement async/await for concurrent operations",
      ],
    },
  ];

  const handlePromptClick = (prompt: string) => {
    setInputText(prompt);
  };

  return (
    <div className="flex flex-col h-full bg-linear-to-br from-background via-background to-muted/20">
      <div className="flex-1 flex items-center justify-center overflow-y-auto p-6">
        <div className="text-center max-w-3xl w-full">
          {/* Hero Section */}
          <div className="mb-6">
            <div className="relative inline-flex items-center justify-center w-16 h-16 mb-4">
              <div className="absolute inset-0 bg-primary/20 rounded-2xl animate-pulse"></div>
              <Bot className="h-8 w-8 text-primary relative z-10" />
              <Sparkles className="h-4 w-4 text-primary/60 absolute -top-1 -right-1" />
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">
              Your AI Development Assistant
            </h1>
            <p className="text-sm text-muted-foreground mb-4">
              From code snippets to architecture decisions, I'm here to help you
              build better, faster.
            </p>
          </div>

          {/* Developer Prompt Categories - Tabbed Interface */}
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-foreground mb-4">
              What would you like to build today?
            </h2>

            <Tabs defaultValue="react" className="w-full">
              <TabsList className="grid w-full grid-cols-4">
                {writingCategories.map((category) => (
                  <TabsTrigger
                    key={category.id}
                    value={category.id}
                    className="flex items-center gap-1.5 text-xs"
                  >
                    {category.icon}
                    <span className="hidden sm:inline">{category.title}</span>
                  </TabsTrigger>
                ))}
              </TabsList>

              {writingCategories.map((category) => (
                <TabsContent
                  key={category.id}
                  value={category.id}
                  className="mt-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {category.prompts.map((prompt, promptIndex) => (
                      <button
                        key={promptIndex}
                        onClick={() => handlePromptClick(prompt)}
                        className="p-3 text-left text-sm rounded-lg bg-muted/30 hover:bg-muted/50 transition-all duration-200 border border-muted/50 hover:border-muted group"
                      >
                        <span className="text-foreground group-hover:text-primary transition-colors">
                          {prompt}
                        </span>
                      </button>
                    ))}
                  </div>
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </div>
      </div>

      {/* Input Area */}
      <div className="border-t bg-background/95 backdrop-blur-sm">
        <div className="p-4">
          <ChatInput
            sendMessage={onNewChatMessage}
            placeholder="Ask a coding question, request code examples, or get architecture advice..."
            value={inputText}
            onValueChange={setInputText}
            className="p-4!"
            isGenerating={false}
            onStopGenerating={() => {}}
          />
          <div className="flex items-center justify-center gap-4 mt-3 text-xs text-muted-foreground">
            <span>Press Enter to send</span>
            <span>•</span>
            <span>Shift + Enter for new line</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const MessageListEmptyIndicator = memo(() => (
  <div className="h-full flex items-center justify-center">
    <div className="text-center px-4">
      <div className="relative inline-flex items-center justify-center w-12 h-12 mb-4">
        <div className="absolute inset-0 bg-primary/10 rounded-xl"></div>
        <Bot className="h-6 w-6 text-primary/80 relative z-10" />
      </div>
      <h2 className="text-lg font-medium text-foreground mb-2">
        Ready to Code
      </h2>
      <p className="text-sm text-muted-foreground">
        Start the conversation and let's build something amazing together.
      </p>
    </div>
  </div>
));

MessageListEmptyIndicator.displayName = "MessageListEmptyIndicator";

const MessageListContent = memo(() => {
  const { messages, thread } = useChannelStateContext();
  const isThread = !!thread;

  const hasMessages = useMemo(() => {
    return messages && messages.length > 0;
  }, [messages]);

  if (isThread) return null;

  return (
    <div className="flex-1 min-h-0">
      {!hasMessages ? (
        <MessageListEmptyIndicator />
      ) : (
        <MessageList Message={ChatMessage} />
      )}
    </div>
  );
});

MessageListContent.displayName = "MessageListContent";

export const ChatInterface: React.FC<ChatInterfaceProps> = ({
  onToggleSidebar,
  onNewChatMessage,
  backendUrl,
}) => {
  const { channel } = useChatContext();
  const agentStatus = useAIAgentStatus({
    channelId: channel?.id ?? null,
    backendUrl,
  });

  const ChannelMessageInputComponent = memo(() => {
    const { sendMessage } = useChannelActionContext();
    const { channel, messages } = useChannelStateContext();
    const { aiState } = useAIState(channel);
    const [inputText, setInputText] = useState("");
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    const isGenerating = useMemo(
      () =>
        aiState === "AI_STATE_THINKING" ||
        aiState === "AI_STATE_GENERATING" ||
        aiState === "AI_STATE_EXTERNAL_SOURCES",
      [aiState]
    );

    // Find the latest AI message only when needed
    const latestAiMessage = useMemo(() => {
      if (!isGenerating || !messages) return null;
      return [...messages].reverse().find((m) => m.user?.id.startsWith("ai-bot"));
    }, [messages, isGenerating]);

    const handleStopGenerating = useCallback(() => {
      if (channel && latestAiMessage) {
        channel.sendEvent({
          type: "ai_indicator.stop",
          cid: channel.cid,
          message_id: latestAiMessage.id,
        });
      }
    }, [channel, latestAiMessage]);

    const handleSendMessage = useCallback(
      (message: { text: string }) => {
        sendMessage({
          localMessage: { text: message.text },
          message: { text: message.text },
        });
      },
      [sendMessage]
    );

    return (
      <ChatInput
        sendMessage={handleSendMessage}
        value={inputText}
        onValueChange={setInputText}
        textareaRef={textareaRef as React.RefObject<HTMLTextAreaElement>}
        showPromptToolbar={true}
        className="p-4!"
        isGenerating={isGenerating}
        onStopGenerating={handleStopGenerating}
      />
    );
  });

  ChannelMessageInputComponent.displayName = "ChannelMessageInputComponent";

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Enhanced Header */}
      <header className="shrink-0 flex items-center justify-between px-4 py-3 border-b bg-background/95 backdrop-blur-sm z-10">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleSidebar}
            className="lg:hidden h-9 w-9"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-8 h-8 bg-linear-to-br from-primary to-primary/80 rounded-lg flex items-center justify-center">
                <Bot className="h-4 w-4 text-primary-foreground" />
              </div>
              {channel?.id && agentStatus.status === "connected" && (
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-background"></div>
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {channel?.data?.name || "New Dev Session"}
              </h2>
              <p className="text-xs text-muted-foreground">
                AI Development Assistant • Always learning
              </p>
            </div>
          </div>
        </div>
        {channel?.id && (
          <AIAgentControl
            status={agentStatus.status}
            loading={agentStatus.loading}
            error={agentStatus.error}
            toggleAgent={agentStatus.toggleAgent}
            checkStatus={agentStatus.checkStatus}
            channelId={channel.id}
          />
        )}
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-h-0">
        {!channel ? (
          <EmptyStateWithInput onNewChatMessage={onNewChatMessage} />
        ) : (
          <Channel channel={channel}>
            <Window>
              <MessageListContent />
              <ChannelMessageInputComponent />
            </Window>
          </Channel>
        )}
      </div>
    </div>
  );
};
