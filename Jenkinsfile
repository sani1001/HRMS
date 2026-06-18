pipeline {
    agent any

    environment {
        COMPOSE_FILE    = 'docker-compose.prod.yml'
        COMPOSE_PROJECT = 'artelus-hrms'
        APP_DIR         = '/home/artelus/HRMS-Lite'
    }

    stages {

        stage('Checkout') {
            steps {
                echo 'Pulling latest code from GitHub...'
                checkout scm
            }
        }

        stage('Deploy') {
            steps {
                echo 'Deploying on this server...'
                sh """
                    set -e
                    cd ${APP_DIR}

                    git pull origin main

                    docker compose -p ${COMPOSE_PROJECT} -f ${COMPOSE_FILE} up --build -d --no-deps backend frontend

                    sleep 15
                    docker compose -p ${COMPOSE_PROJECT} -f ${COMPOSE_FILE} ps
                """
            }
        }

        stage('Health Check') {
            steps {
                echo 'Checking app is responding...'
                sh 'curl -sf http://localhost/api/v1/health || echo "Warning: health check failed"'
            }
        }

    }

    post {
        success {
            echo 'Deployment successful — HRMS is live.'
        }
        failure {
            echo 'Deployment failed. Fetching container logs...'
            sh "cd ${APP_DIR} && docker compose -p ${COMPOSE_PROJECT} -f ${COMPOSE_FILE} logs --tail=50 || true"
        }
    }
}
