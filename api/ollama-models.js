export function parseOllamaModels(output) {
  const data = JSON.parse(output);
  if (!Array.isArray(data?.models) || data.models.some((model) => typeof model?.name !== 'string' || !model.name.trim())) {
    throw new Error('Invalid Ollama model response');
  }
  return data.models.map((model) => model.name);
}
