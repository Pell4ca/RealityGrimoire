# 保存先: card-battle-app/backend/app.py
import os
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS
from openai import OpenAI

load_dotenv()

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
MODEL_NAME = "gpt-4.1-mini"


@app.route("/api/health", methods=["GET"])
def health_check():
    return jsonify({"status": "ok", "model": MODEL_NAME})


@app.route("/api/test-ai", methods=["GET"])
def test_ai():
    try:
        response = client.chat.completions.create(
            model=MODEL_NAME,
            messages=[
                {"role": "user", "content": "疎通テストです。一言だけ返答してください。"}
            ],
            max_tokens=50,
        )
        return jsonify({
            "model": MODEL_NAME,
            "reply": response.choices[0].message.content,
        })
    except Exception as e:
        return jsonify({"detail": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5001)