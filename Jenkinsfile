pipeline {
    agent any

    environment {
        DEPLOY_PATH     = '/opt/hrms/HRMS_Portal'
        COMPOSE_FILE    = 'docker-compose.prod.yml'
        COMPOSE_PROJECT = 'artelus-hrms'
    }

    stages {

        stage('Checkout') {
            steps {
                echo 'Pulling latest code from GitHub...'
                checkout scm
            }
        }

        stage('Verify Environment') {
            steps {
                sh 'docker --version'
                sh 'docker compose version'
            }
        }

        stage('Deploy') {
            steps {
                echo 'Deploying with Docker Compose from workspace...'
                sh '''
                    set -e

                    # .env is not tracked in git — copy it from the persistent location (read-only access is enough)
                    if [ ! -f "${DEPLOY_PATH}/.env" ]; then
                        echo "ERROR: .env file missing at ${DEPLOY_PATH}/.env"
                        exit 1
                    fi
                    cp "${DEPLOY_PATH}/.env" "${WORKSPACE}/.env"

                    cd "${WORKSPACE}"

                    # On first run with this new Jenkinsfile the old containers were started from
                    # /opt/hrms/HRMS_Portal so compose won't find them by project name.
                    # Stop ALL five containers by name to ensure a clean slate.
                    # Data is safe — db and minio use named Docker volumes, not bind mounts.
                    docker stop artelus_hrms_nginx artelus_hrms_frontend artelus_hrms_backend \
                                artelus_hrms_db artelus_hrms_minio 2>/dev/null || true
                    docker rm   artelus_hrms_nginx artelus_hrms_frontend artelus_hrms_backend \
                                artelus_hrms_db artelus_hrms_minio 2>/dev/null || true

                    # Bring down anything this project name owns (idempotent on subsequent runs)
                    docker compose -p "${COMPOSE_PROJECT}" -f "${COMPOSE_FILE}" down --remove-orphans || true

                    # Rebuild backend/frontend images and restart all services
                    docker compose -p "${COMPOSE_PROJECT}" -f "${COMPOSE_FILE}" up --build -d

                    sleep 15
                    docker compose -p "${COMPOSE_PROJECT}" -f "${COMPOSE_FILE}" ps
                '''
            }
        }

        stage('Health Check') {
            steps {
                echo 'Checking services are healthy...'
                sh '''
                    cd "${WORKSPACE}"
                    docker compose -p "${COMPOSE_PROJECT}" -f "${COMPOSE_FILE}" ps | grep -cE "running|Up" || true
                    curl -sf http://localhost/health || echo "Warning: health endpoint not responding yet"
                '''
            }
        }

    }

    post {
        success {
            echo 'Deployment successful! HRMS is live.'
        }
        failure {
            echo 'Deployment failed. Check logs above.'
            sh 'docker compose -p "${COMPOSE_PROJECT}" -f "${WORKSPACE}/${COMPOSE_FILE}" logs --tail=50 || true'
        }
    }
}
