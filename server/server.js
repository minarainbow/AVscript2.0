// server.js
import OpenAI from "openai";
import express from "express";
import cors from "cors";

const app = express();
app.use(cors());
app.use(express.json());

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY }); // set on Glitch/Render dashboard

app.post("/image-describe", async (req, res) => {
  try {
    const { imageUrl } = req.body;
    const response = await openai.chat.completions.create({
      model: "gpt-4-vision-preview",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "What is in this image?" },
            { type: "image_url", image_url: { url: imageUrl } }
          ],
        }
      ]
    });
    res.json({ description: response.choices[0].message.content });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
app.listen(3000, () => console.log("Server running!"));
