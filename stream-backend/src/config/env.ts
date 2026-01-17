
import { config } from 'dotenv';
import { expand } from 'dotenv-expand';
import { z } from 'zod';
expand(config());

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production']).default('development'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

    STREAM_API_KEY: z.string(),
    STREAM_API_SECRET: z.string(),
    OPENAI_API_KEY: z.string(),
    TAVILY_API_KEY: z.string(),
    
    PORT: z.number().default(5001),
    
  });

type Env = z.infer<typeof EnvSchema>;
let env: Env;

try {
  env = EnvSchema.parse(process.env);
  if (env.NODE_ENV === 'development') {
    console.info('----> Development environment detected: ', env);
  }
} catch (e) {
  const error = e as z.ZodError;
  const missingEnvs = error.issues
    .map((issue) => issue.path.join('.') + ' - ' + issue.message)
    .join('\n');

  console.log('missingEnvs: ', missingEnvs);

  console.error('❌ Invalid environment variables', process.env);
  console.info('❌ Missing Env: ', missingEnvs);
  process.exit(1);
}

export { env };
export type { Env };
