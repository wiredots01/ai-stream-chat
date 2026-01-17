import cors from "cors";

import express from "express";
import { env } from "./config/env";


const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.json({ message: "AI Stream Backend is running" });
});

app.listen(env.PORT, () => {
  console.info(`Server is running on port ${env.PORT}`);
});
