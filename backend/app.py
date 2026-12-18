import base64
import io
import json
import os
import random
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from openai import OpenAI
from PIL import Image, ImageOps, UnidentifiedImageError

load_dotenv()


#パス定義(実行時のカレントディレクトリに依存しないよう絶対パスで解決)
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR =BASE_DIR / "data"
CARDS_FILE = DATA_DIR / "cards.json"
CARDS_IMAGE_DIR = BASE_DIR / "static" / "cards"

app = Flask(__name__, static_folder=str(BASE_DIR / "static"))
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024
app.json.ensure_ascii = False

CORS(
    app,
    resources={
        r"/api/*":{"origins":"*"},
        r"/static/*":{"origins":"*"},
    },
)


client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
MODEL_NAME = "gpt-4.1-mini"
JST = timezone(timedelta(hours=9))
FILE_LOCK = threading.Lock()

#レアリティ出現確率・合計ステータス上限
RARITY_CHOICES = ["N", "R", "SR", "SSR"]
RARITY_WEIGHTS = [45,35,15,5]
RARITY_STAT_LIMITS = {
    "N": 200,
    "R":230,
    "SR": 260,
    "SSR": 290,
}

#ステータス最低保証値(合計100)
MIN_STATS = {
    "hp": 60,
    "atk": 20,
    "def": 10,
    "spd": 10,
}

#スキル種別ごとの固定クールタイム
SKILL_COOLDOWNS = {
    "heavy_attack":2,
    "pierce":2,
    "buff_atk":2,
    "heal":3,
    "taunt_guard":3,
}

# OpenAI Structured Outputs 用 JSON　Schema
# strict: True 制約に従い、全項目をrequiredに含め、additional PropertiesをFalseに設定
CARD_AI_SCHEMA = {
    "name": "scan_card_generation",
    "strict": True,
    "schema": {
        "type": "object",
        "properties": {
            "name": {
                "type": "string",
                "description": "物体の特徴を反映した日本語のカード名(15文字以内目安)"
                },
                "object_label": {
                    "type":"string",
                    "description":"画像から認識した実物の物体名(15文字以内目安)",
                },
                "element": {
                    "type":"string",
                    "enum":["fire", "water", "wood", "light", "dark"],
                    "description":"物体の色・材質・用途から連想される属性"
                    },
                "hp_weight": {
                "type": "integer",
                "description": "体力への配分重み（1から100の整数）",
                },
                "atk_weight": {
                    "type": "integer",
                    "description": "攻撃力への配分重み（1から100の整数）",
                },
                "def_weight": {
                    "type": "integer",
                    "description": "防御力への配分重み（1から100の整数）",
                },
                "spd_weight": {
                    "type": "integer",
                    "description": "素早さへの配分重み（1から100の整数）",
                },
                "skill_name": {
                    "type": "string",
                    "description": "必殺技の名称（15文字以内目安）",
                },
                "skill_type": {
                    "type": "string",
                    "enum": ["heavy_attack", "heal", "buff_atk", "pierce","taunt_guard"],
                    "description": "必殺技の効果種別",
                },
                "skill_description": {
                    "type": "string",
                    "description": "必殺技の演出用説明文（35文字以内目安）",
                },
                "flavor_text": {
                    "type": "string",
                    "description": "画像に写っている物体の色・材質・状態に触れた解説文（40から60文字目安）",
                },
        },
        "required": [
            "name",
            "object_label",
            "element",
            "hp_weight",
            "atk_weight",
            "def_weight",
            "spd_weight",
            "skill_name",
            "skill_type",
            "skill_description",
            "flavor_text",
        ],
        "additionalProperties": False,
    },
}

def ensure_storage() -> None:
    # 保存先ディレクトリと空のcards.jsonを自動生成する
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CARDS_IMAGE_DIR.mkdir(parents=True,exist_ok=True)
    if not CARDS_FILE.exists():
        CARDS_FILE.write_text("[]",encoding="utf-8")

def load_cards() -> list[dict]:
    # cards.jsonからカード一覧を読み込む
    ensure_storage()
    with FILE_LOCK:
        content = CARDS_FILE.read_text(encoding="utf-8").strip()
        if not content:
            return []
        return json.loads(content)
        
def save_cards(cards: list[dict]) -> None:
    #カード一覧をjsonに書き込む。
    ensure_storage()
    with FILE_LOCK:
        CARDS_FILE.write_text(
            json.dumps(cards, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        
def normalize_status(ai_data:dict, rarity:str) -> dict[str,int]:
    #AIが出力した重みを、レアリティ上限値と最低保証ちの範囲で正規化する
    total_limit = RARITY_STAT_LIMITS[rarity]
    pool = total_limit - sum(MIN_STATS.values())
    
    weights = {
        "hp":max(1, min(100, int(ai_data["hp_weight"]))),
        "atk":max(1, min(100, int(ai_data["atk_weight"]))),
        "def":max(1, min(100, int(ai_data["def_weight"]))),
        "spd":max(1, min(100, int(ai_data["spd_weight"]))),
    }
    weight_sum = sum(weights.values())

    allocated = {
        stat: int(pool * weights[stat] / weight_sum)
        for stat in ("hp", "atk", "def", "spd")
    }
    remainder = pool - sum(allocated.values())
    allocated["hp"] += remainder
    
    return{
        stat:MIN_STATS[stat] + allocated[stat]
        for stat in ("hp", "atk", "def", "spd")
    }
    
def preprocess_image_to_jpeg(file_stream) -> bytes:
    #アップロード画像を向き補正、RGB変換、長辺800px以下へリサイズしJPEGバイト列で返す
    with Image.open(file_stream) as img:
        img = ImageOps.exif_transpose(img)
        if img.mode != "RGB":
            img = img.convert("RGB")
        img.thumbnail((800, 800), Image.Resampling.LANCZOS)
        
        buffer = io.BytesIO()
        img.save(buffer, format="JPEG", quality=85, optimize=True)
        return buffer.getvalue()
    
    
@app.route("/api/health", methods=["GET"])
def health_check():
    return jsonify({"status": "ok", "model": MODEL_NAME})

@app.route("/api/test-ai", methods=["GET"])
def test_ai():
    try:
        response = client.chat.completions.create(
            model= MODEL_NAME,
            messages=[
                {"role":"user", "content":"疎通テストです。一言だけ返答してください。"}
            ],
            max_tokens=50,
        )
        return jsonify(
            {
                "model":MODEL_NAME,
                "reply":response.choices[0].message.content,
            }
        )
    except Exception as e:
        return jsonify({"detail": str(e)}),500
    
@app.route("/api/cards", methods=["GET"])
def list_cards():
    cards = load_cards()
    return jsonify({"cards": cards})

@app.route("/api/generate-card", methods=["POST"])
def generate_card():
    if "image" not in request.files:
        return jsonify({"detail":"画像ファイルがありません。"}),400
    
    image_file = request.files["image"]
    if not image_file or image_file.filename == "":
        return jsonify({"detail":"ファイルが選択されていません。"}),400
    
    try:
        jpeg_bytes = preprocess_image_to_jpeg(image_file.stream)
    except UnidentifiedImageError:
        return jsonify({"detail":"対応していない画像形式です。JPEGまたはPNG画像を選択してください。"}),400
    except Exception as e:
        return jsonify({"detail":f"画像の前処理に失敗しました。{e}"}),400
    
    rarity = random.choices(RARITY_CHOICES, weights=RARITY_WEIGHTS, k=1)[0]
    image_b64 = base64.b64encode(jpeg_bytes).decode("utf-8")
    
    system_prompt = (
        "あなたは現実世界の物体写真をバトルカード化するゲームマスターです。"
        "写真に写っている主要な物体を１つ特定し、その色・材質・形状・用途から"
        "整合性のあるカードデータをJSONスキーマに従って生成してください。"
        "重み(hp_weight, atk_weight, def_weight, spd_weight)は、"
        "硬い・重い物質はdefやhpを高く、鋭い・熱や電気を扱う物体はatkを高く、"
        "軽い・小型・通信や移動に関わる物体はspdを高くするなど、特徴に応じて差をつけてください。"
        "防御上昇と全体挑発を行う skill_type 'taunt_guard' の割り当ても検討してください。"
        "taunt_guard の説明文では、敵の攻撃を自身に惹きつける旨を記述すること。"
    )
    user_prompt = (
        f"この写真に写っている物体からレアリティ「{rarity}」に相応しい"
        "バトルカードのデータを生成してください。"
    )
    
    try:
        response = client.chat.completions.create(
            model=MODEL_NAME,
            messages=[
                {"role": "system", "content": system_prompt},
                {
                    "role":"user",
                    "content":[
                        {"type": "text","text": user_prompt },
                        {
                            "type": "image_url",
                            "image_url": {
                                "url":f"data:image/jpeg;base64,{image_b64}",
                                "detail":"auto",
                            },
                        },
                    ],
                },
            ],
            response_format={
                "type":"json_schema",
                "json_schema":CARD_AI_SCHEMA,
            },
            max_tokens=500,
        )
        
        message = response.choices[0].message
        if getattr(message,"refusal", None):
            return jsonify({"detail":f"AIにより生成が拒否されました:{message.refusal}"}),422
        
        ai_data = json.loads(message.content)
    except Exception as e:
        return jsonify({"detail":f"AIによるカード生成に失敗しました:{e}"}), 500
    
    stats = normalize_status(ai_data,rarity)
    card_id = str(uuid.uuid4())
    skill_type = ai_data["skill_type"]
    
    #AI生成が成功してから画像ファイルとJSONを保存
    ensure_storage()
    image_path = CARDS_IMAGE_DIR / f"{card_id}.jpg"
    image_path.write_bytes(jpeg_bytes)
    
    new_card = {
        "id": card_id,
        "name": ai_data["name"],
        "object_label": ai_data["object_label"],
        "rarity": rarity,
        "element": ai_data["element"],
        "hp": stats["hp"],
        "atk": stats["atk"],
        "def": stats["def"],
        "spd": stats["spd"],
        "skill_name": ai_data["skill_name"],
        "skill_type": skill_type,
        "skill_cooldown": SKILL_COOLDOWNS[skill_type],
        "skill_description": ai_data["skill_description"],
        "flavor_text": ai_data["flavor_text"],
        "image_url": f"/static/cards/{card_id}.jpg",
        "created_at": datetime.now(JST).isoformat(timespec="seconds"),
    }
    
    cards = load_cards()
    cards.append(new_card)
    save_cards(cards)
    
    return jsonify(new_card),201

@app.route("/api/cards/<card_id>", methods=["DELETE"])
def delete_card(card_id:str):
    cards = load_cards()
    remaining = [card for card in cards if card["id"] != card_id]
    if len(remaining) == len (cards):
        return jsonify({"detail": "指定されたカードが見つかりません。"}), 404
    
    save_cards(remaining)
    
    image_path = CARDS_IMAGE_DIR / f"{card_id}.jpg"
    if image_path.exists():
        image_path.unlink()
        
    return jsonify({"deleted_id": card_id}), 200

if __name__ == "__main__":
    ensure_storage()
    app.run(debug=True, port=5001)