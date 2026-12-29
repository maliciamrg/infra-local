import React from 'react';

export const aclHelpSteps = [
  'In the TrueNAS web UI, open Datasets, select a listed dataset, and open its Permissions / Edit ACL screen (labels vary by version).',
  'Review the current ACL and confirm the david user and its primary group are david before making changes. Do not replace the ACL with a preset or apply changes recursively without reviewing their impact.',
  'The check expects a trivial POSIX ACL owned by david:david: owner and group read, write and execute; other read and execute, without write (rwx/rwx/r-x).',
  'Extra named or default entries, NFSv4 ACLs and other ACL types do not match this check. Review them manually; changing ACLs or masks can affect other users and services.',
  'Save changes only after reviewing their impact, then rerun the quality gate. Other users have read and execute access on the dataset root. This check does not verify share access, effective permissions or existing children.'
];

export function hasAclMismatch(result) {
  return result?.datasets?.some((dataset) => !dataset.ok && dataset.reason === 'acl') === true;
}

export default function TrueNasAclHelp() {
  return (
    <div className="acl-help">
      <strong>Quick how-to: review dataset ACLs</strong>
      <ol>
        {aclHelpSteps.map((step) => <li key={step}>{step}</li>)}
      </ol>
    </div>
  );
}
