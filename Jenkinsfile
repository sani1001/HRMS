pipeline {
    agent any

    // Jenkins runs in a container with /home/artelus/HRMS-Lite and the host's
    // Docker socket mounted in, so paths below resolve identically inside the
    // container and on the host (which is what the Docker daemon sees).
    environment {
        COMPOSE_FILE = 'docker-compose.prod.yml'
        APP_DIR      = '/home/artelus/HRMS-Lite'
    }

    options {
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
    }

    triggers {
        githubPush()
    }

    stages {

        stage('Pull latest code') {
            steps {
                // Token comes from the Jenkins credentials store (ID: github-hrms),
                // injected only for this step and masked in the build log.
                withCredentials([usernamePassword(
                    credentialsId: 'github-hrms',
                    usernameVariable: 'GIT_USER',
                    passwordVariable: 'GIT_TOKEN'
                )]) {
                    sh '''
                        set -e
                        cd "$APP_DIR"
                        git fetch "https://${GIT_USER}:${GIT_TOKEN}@github.com/SaniArtelus/HRMS-Lite.git" main
                        git reset --hard FETCH_HEAD
                        git log --oneline -1
                    '''
                }
            }
        }

        stage('Deploy') {
            steps {
                sh '''
                    set -e
                    cd "$APP_DIR"
                    docker compose -f "$COMPOSE_FILE" up --build -d --no-deps backend frontend
                    docker compose -f "$COMPOSE_FILE" ps
                '''
            }
        }

        stage('Health Check') {
            steps {
                // Probe the FastAPI /health route from inside the backend
                // container; retry for up to ~60 s while it boots.
                sh '''
                    for i in $(seq 1 12); do
                        if docker exec artelus_hrms_backend python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health', timeout=5)"; then
                            echo "Backend is healthy."
                            exit 0
                        fi
                        echo "Waiting for backend... ($i/12)"
                        sleep 5
                    done
                    echo "Backend failed health check."
                    exit 1
                '''
            }
        }

    }

    post {
        success {
            echo 'Deployment successful — HRMS is live at https://hrms.gotdns.ch'
        }
        failure {
            echo 'Deployment failed. Fetching container logs...'
            sh 'cd "$APP_DIR" && docker compose -f "$COMPOSE_FILE" logs --tail=50 backend frontend || true'
        }
    }
}
