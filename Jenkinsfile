// Quality gates for every branch. It builds, tests and keeps the built app. It does not deploy.
//
// Jenkins needs the Docker Pipeline plugin, and a "Secret text" credential with the id
// github-packages-read that holds a GitHub token with only the read:packages scope.
pipeline {
  agent {
    docker {
      // The same Playwright version as package.json. Change both together.
      image 'mcr.microsoft.com/playwright:v1.66.0-noble'
      args '--ipc=host'
    }
  }

  options {
    timeout(time: 20, unit: 'MINUTES')
    disableConcurrentBuilds()
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    CI = 'true'
    // Outside the checkout, so the lint and format checks never see pnpm's own files.
    HOME = "${env.WORKSPACE_TMP}/home"
    NPM_CONFIG_USERCONFIG = "${env.WORKSPACE_TMP}/npmrc"
  }

  stages {
    stage('Install') {
      steps {
        sh 'npm install --global --prefix "$HOME/pnpm" pnpm@10.19.0'
        withCredentials([string(credentialsId: 'github-packages-read', variable: 'NPM_TOKEN')]) {
          // The file holds the name of the variable, not the token itself.
          sh '''
            echo '//npm.pkg.github.com/:_authToken=${NPM_TOKEN}' > "$NPM_CONFIG_USERCONFIG"
            "$HOME/pnpm/bin/pnpm" install --frozen-lockfile
            rm "$NPM_CONFIG_USERCONFIG"
          '''
        }
      }
    }
    stage('Lint and format') {
      steps { sh 'PATH="$HOME/pnpm/bin:$PATH" pnpm lint' }
    }
    stage('Unit and component tests') {
      steps { sh 'PATH="$HOME/pnpm/bin:$PATH" pnpm test' }
    }
    stage('Type check and build') {
      steps { sh 'PATH="$HOME/pnpm/bin:$PATH" pnpm build' }
    }
    stage('Browser and accessibility tests') {
      steps { sh 'PATH="$HOME/pnpm/bin:$PATH" pnpm test:e2e' }
    }
    stage('Dependency audit') {
      // What ships to people. Development tools are not included.
      steps { sh 'PATH="$HOME/pnpm/bin:$PATH" pnpm audit --prod' }
    }
  }

  post {
    success {
      archiveArtifacts artifacts: 'dist/**', fingerprint: true
    }
    unsuccessful {
      archiveArtifacts artifacts: 'test-results/**', allowEmptyArchive: true
    }
  }
}
