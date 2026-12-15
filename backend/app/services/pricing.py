# Approximate USD pricing per 1,000,000 tokens (input, output)
MODEL_PRICING_PER_1M = {
    "gpt-4o": (2.50, 10.00),
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4.1-mini": (0.40, 1.60),
    "gpt-4.1": (2.00, 8.00),
    "claude-3-5-sonnet": (3.00, 15.00),
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-pro": (1.25, 10.00),
}


def calculate_cost_usd(model: str, input_tokens: int, output_tokens: int) -> float:
    key = (model or "gpt-4o-mini").lower()
    in_rate, out_rate = MODEL_PRICING_PER_1M.get(key, (0.50, 1.50))
    cost = (max(0, input_tokens) / 1_000_000.0) * in_rate + (
        max(0, output_tokens) / 1_000_000.0
    ) * out_rate
    return round(cost, 6)
