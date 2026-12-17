// server.js
import OpenAI from "openai";
import express from "express";
import cors from "cors";

const app = express();
app.use(cors());
app.use(cors({
  origin: "*", // (or restrict to your frontend URL)
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type"],
}));

app.use(express.json());


const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.post("/image-describe", async (req, res) => {
    console.log("here")
  try {
    const { imageUrl } = req.body;
    const response = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Describe this frame in 3 or fewer sentences." },
            { type: "image_url", image_url: {
                url: imageUrl,
            }, }
          ],
        }
      ]
    });
    res.json({ description: response.choices[0].message.content });
  } catch (e) {
    console.error("OpenAI error:", e);
    res.status(500).json({ error: e });
  }
});
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
