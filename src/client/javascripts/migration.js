const migrationApp = document.getElementById('migration-app')

if (migrationApp) {
  const crumb = migrationApp.dataset.crumb

  async function readResponse(response) {
    const responseText = await response.text()

    if (!responseText) {
      return {}
    }

    try {
      return JSON.parse(responseText)
    } catch {
      return { message: responseText }
    }
  }

  async function postJson(path, payload) {
    const response = await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ ...payload, crumb })
    })
    const result = await readResponse(response)

    if (!response.ok) {
      throw new Error(result.message || `Request failed (${response.status})`)
    }

    return result
  }

  document.getElementById('uploadFile').addEventListener('click', async () => {
    const file = document.getElementById('jsonFile').files[0]
    const uploadResult = document.getElementById('uploadResult')

    if (!file) {
      uploadResult.textContent = 'Please select a JSON file.'
      return
    }

    if (!file.name.toLowerCase().endsWith('.json')) {
      uploadResult.textContent = 'Only JSON files are allowed.'
      return
    }

    try {
      const input = JSON.parse(await file.text())
      const result = await postJson('/upload', {
        objectKey: file.name,
        input
      })

      uploadResult.textContent = result.message || 'File uploaded successfully.'
    } catch (error) {
      uploadResult.textContent = error.message || 'Failed to upload file.'
    }
  })

  document
    .getElementById('runMigration')
    .addEventListener('click', async () => {
      const file = document.getElementById('inputValue').value.trim()
      const resultElement = document.getElementById('result')

      if (!file) {
        resultElement.textContent = 'Please enter a migration filename.'
        return
      }

      try {
        const result = await postJson('/migration', { file })

        resultElement.textContent =
          result.message || 'Migration completed successfully.'
      } catch (error) {
        resultElement.textContent = error.message || 'Failed to run migration.'
      }
    })
}
