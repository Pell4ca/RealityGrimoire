const ELEMENT_CONFIG = {
    fire: {label:"炎", className:"element-fire"},
    water: {label:"水",className:"element-water"},
    wood: {label:"木",className:"element-wood"},
    light: {label:"光",className:"element-light"},
    dark: {label:"闇",className:"element-dark"},
};

const SKILL_TYPE_LABELS = {
    heavy_attack: "強攻撃",
    heal: "回復",
    buff_atk: "攻撃強化",
    pierce: "防御貫通",
};

export default function CradItem({ card, apiBaseUrl, onDelete}){
    const elementInfo =ELEMENT_CONFIG[card.element] || {
        label: card.element,
        className: "element-default",
    };
    const skillTypeLabel = SKILL_TYPE_LABELS[card.skill_type] || card.skill_type;
    const rarityClass = `rarity-${(card.rarity || "N").toLowerCase()}`;

    return(
        <article className={`battle-card ${rarityClass}`}>
            <header className="card-header">
                <span className={`card-rarity-badge ${rarityClass}`}>{card.rarity}</span>
                <h3 className="card-title" title="{card-name}">
                    {card.name}
                </h3>
                <span className={`card-element-badge ${elementInfo.className}`}>
                    {elementInfo.label}
                </span>
            </header>

            <div className="card-image-frame">
                <img 
                src={`${apiBaseUrl}${card.image_url}`}
                alt={card.object_label}
                className="card-image"
                loading="lazy"
                />
                <span className="card-object-tag">認識: {card.object_label}</span>
            </div>

            <div className="card-stats-grid">
                <div className="stat-box">
                    <span className="stat-label">HP</span>
                    <span className="stat-value">{card.hp}</span>
                </div>
                <div className="stat-box">
                    <span className="stat-label">ATK</span>
                    <span className="stat-value">{card.atk}</span>
                </div>
                <div className="stat-box">
                    <span className="stat-label">DEF</span>
                    <span className="stat-value">{card.def}</span>
                </div>
                <div className="stat-box">
                    <span className="stat-label">SPD</span>
                    <span className="stat-value">{card.spd}</span>
                </div>
            </div>

            <div className="card-skill-box">
                <div className="skill-header">
                    <span className="skill-name">{card.skill_name}</span>
                    <span className="skill-meta">
                        {skillTypeLabel} / CT:{card.skill_cooldown}
                    </span>
                </div>
                <p className="skill-desc">{card.skill_description}</p>
            </div>

            <p className="card-flavor">{card.flavor_text}</p>

            {onDelete && (
                <footer className="card-footer">
                    <button
                    type="button"
                    className="card-delete-btn"
                    onClick={() => onDelete(card.id, card.name)}
                    >
                    削除
                    </button>
                </footer>
            )}
        </article>
    );
}