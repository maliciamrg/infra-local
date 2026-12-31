// Registers the "worker" node and hands its secret to the jenkins-worker container.
import hudson.slaves.DumbSlave
import hudson.slaves.JNLPLauncher
import jenkins.model.Jenkins
import jenkins.slaves.JnlpSlaveAgentProtocol

def jenkins = Jenkins.get()
if (jenkins.getNode('worker') == null) {
    def launcher = new JNLPLauncher()
    launcher.webSocket = true
    def node = new DumbSlave('worker', '/var/lib/jenkins-agent', launcher)
    node.numExecutors = 2
    node.labelString = 'docker'
    jenkins.addNode(node)
    // Builds run on the worker, not on the controller.
    jenkins.numExecutors = 0
    jenkins.save()
}

def secret = new File(jenkins.rootDir, 'agent/secret')
secret.parentFile.mkdirs()
secret.text = JnlpSlaveAgentProtocol.SLAVE_SECRET.mac('worker')
